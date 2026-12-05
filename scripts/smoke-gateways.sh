#!/usr/bin/env bash
# Step 5 smoke: gateway sessions + signed webhooks. App must run with GATEWAY_SYBERPAY_SECRET=$SECRET and GATEWAY_MYCASHI_SECRET set;
# CRON_SECRET as in the other scripts. Webhooks are signed here with openssl exactly like a gateway would.
BASE=${BASE:-http://localhost:3100}; PW=${PW:-ChangeMe!12345}; PGURL=${PGURL:-postgresql://store:store@localhost:5432/sudan_store}
SECRET=${SECRET:-sandbox-secret-syberpay-0123456789}; CASHI_SECRET=${CASHI_SECRET:-sandbox-secret-mycashi-0123456789}; CRON_SECRET=${CRON_SECRET:-dev-cron-secret-change-me}; fail=0
chk() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got $2, want $3)"; fail=1; fi; }
j() { curl -s "$@"; }; code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
sql() { psql "$PGURL" -Atc "$1"; }; JH='content-type: application/json'
login() { curl -s -o /dev/null -c "$1" -XPOST "$BASE/api/v1/auth/login" -H "$JH" -d "{\"phone\":\"$2\",\"password\":\"$PW\"}"; }
own=$(mktemp); ver=$(mktemp); disp=$(mktemp); cm=$(mktemp); login $own 0900000000; login $ver +249900000001; login $disp +249900000002; login $cm +249900000003
RUN=$RANDOM$RANDOM; SLUG="gw-$RUN"
PID=$(j -b $cm -XPOST $BASE/api/v1/admin/products -H "$JH" -d "{\"slug\":\"$SLUG\",\"categorySlug\":\"men-tshirts\",\"titleAr\":\"بوابة\",\"productType\":\"APPAREL\",\"basePriceSdg\":1000}" | jq -r .id)
VID=$(j -b $cm -XPOST $BASE/api/v1/admin/products/$PID/variants -H "$JH" -d "{\"sku\":\"$SLUG-M\",\"stockQty\":30}" | jq -r .id)
PSD=$(j $BASE/api/v1/shipping/zones | jq '[.zones[]|select(.cityNameAr=="بورتسودان")][0].id')
mk() { j -XPOST $BASE/api/v1/orders -H "$JH" -d "{\"items\":[{\"variantId\":\"$VID\",\"qty\":1}],\"zoneId\":$PSD,\"paymentPolicy\":\"PREPAID_FULL\",\"guestName\":\"زبون\",\"guestPhone\":\"0912345678\",\"addressDetails\":\"قرب السوق\"}"; }
st() { sql "select status from orders where tracking_code='$1'"; }
stock() { sql "select stock_qty||'/'||reserved_qty from product_variants where id='$VID'"; }
hook() { # provider secret body [timestamp] [signature-override]
  local ts=${4:-$(date +%s)}; local sig=${5:-$(printf '%s.%s' "$ts" "$3" | openssl dgst -sha256 -hmac "$2" -hex | sed 's/^.* //')}
  curl -s -w ' %{http_code}' -XPOST $BASE/api/v1/webhooks/payments/$1 -H "$JH" -H "x-timestamp: $ts" -H "x-signature: $sig" -d "$3"; }
ev() { jq -nc --arg e "$1" --arg t "$2" --arg s "$3" --arg o "$4" --argjson a "$5" --arg c "${6:-SDG}" '{eventId:$e,type:$t,sessionRef:$s,orderRef:$o,amount:$a,currency:$c}'; }
pay() { j -XPOST $BASE/api/v1/orders/$1/pay-online -H "$JH" -d "{\"token\":\"$2\",\"provider\":\"$3\"}"; }

chk "payment methods lists online gateways" "$(j $BASE/api/v1/payment-methods | jq -r '[.online[].provider]|sort|join(",")')" "MYCASHI,SYBERPAY"
A=$(mk); AC=$(echo $A | jq -r .trackingCode); AT=$(echo $A | jq -r .trackingToken); AI=$(sql "select id from orders where tracking_code='$AC'"); TOTAL=$(sql "select total_sdg from orders where id='$AI'")
chk "pay-online wrong token 404" "$(code -XPOST $BASE/api/v1/orders/$AC/pay-online -H "$JH" -d '{"token":"nope","provider":"SYBERPAY"}')" 404
chk "pay-online unknown provider 400" "$(code -XPOST $BASE/api/v1/orders/$AC/pay-online -H "$JH" -d "{\"token\":\"$AT\",\"provider\":\"PAYPAL\"}")" 400
chk "pay-online manual provider 400" "$(code -XPOST $BASE/api/v1/orders/$AC/pay-online -H "$JH" -d "{\"token\":\"$AT\",\"provider\":\"BANKAK\"}")" 400
S=$(pay $AC $AT SYBERPAY); SREF=$(sql "select external_tx_ref from payment_transactions where order_id='$AI' and provider='SYBERPAY'")
chk "session created, checkout url returned" "$(echo $S | jq -r '.checkoutUrl|contains("'$SREF'")')" true
chk "API_AUTO PENDING row stored" "$(sql "select flow_type||' '||status from payment_transactions where order_id='$AI'")" "API_AUTO PENDING"
chk "second tap reuses the same session" "$(pay $AC $AT SYBERPAY | jq -r '.checkoutUrl|contains("'$SREF'")') $(sql "select count(*) from payment_transactions where order_id='$AI'")" "true 1"
chk "order still AWAITING_PAYMENT (webhook decides)" "$(st $AC)" AWAITING_PAYMENT

OK=$(ev E1-$RUN payment.succeeded $SREF $AC $TOTAL)
chk "no signature 401" "$(code -XPOST $BASE/api/v1/webhooks/payments/SYBERPAY -H "$JH" -d "$OK")" 401
chk "wrong signature 401" "$(hook SYBERPAY $SECRET "$OK" "" deadbeef | awk '{print $NF}')" 401
chk "signed with other provider's secret 401" "$(hook SYBERPAY $CASHI_SECRET "$OK" | awk '{print $NF}')" 401
chk "stale timestamp (replay of old capture) 401" "$(hook SYBERPAY $SECRET "$OK" $(( $(date +%s) - 3600 )) | awk '{print $NF}')" 401
chk "tampered body 401" "$(SIG=$(printf '%s.%s' "$(date +%s)" "$OK" | openssl dgst -sha256 -hmac $SECRET -hex | sed 's/^.* //'); curl -s -o /dev/null -w '%{http_code}' -XPOST $BASE/api/v1/webhooks/payments/SYBERPAY -H "$JH" -H "x-timestamp: $(date +%s)" -H "x-signature: $SIG" -d "$(echo $OK | sed 's/E1-/E9-/')")" 401
chk "unauthenticated calls stored nothing" "$(sql "select count(*) from webhook_events where event_id like 'E%-$RUN'")" 0
chk "unknown provider path 503" "$(code -XPOST $BASE/api/v1/webhooks/payments/PAYPAL -H "$JH" -d '{}')" 503
chk "malformed signed body 400" "$(hook SYBERPAY $SECRET '{"x":1}' | awk '{print $NF}')" 400
chk "order untouched so far" "$(st $AC)" AWAITING_PAYMENT

# amount mismatch first (must not confirm)
BAD=$(ev EM-$RUN payment.succeeded $SREF $AC 1)
chk "amount mismatch recorded, 200" "$(hook SYBERPAY $SECRET "$BAD" | jq -rR 'split(" ")|.[0]|fromjson|.outcome')" AMOUNT_MISMATCH
chk "mismatch: order NOT confirmed" "$(st $AC)" AWAITING_PAYMENT
chk "mismatch: transaction rejected" "$(sql "select status from payment_transactions where order_id='$AI'")" REJECTED
# customer retries with a new session
S2=$(pay $AC $AT SYBERPAY); SREF2=$(sql "select external_tx_ref from payment_transactions where order_id='$AI' and status='PENDING'")
chk "new session after mismatch" "$([ -n "$SREF2" ] && [ "$SREF2" != "$SREF" ] && echo yes)" yes
chk "wrong currency not confirmed" "$(hook SYBERPAY $SECRET "$(ev EC-$RUN payment.succeeded $SREF2 $AC $TOTAL USD)" | jq -rR 'split(" ")|.[0]|fromjson|.outcome')" AMOUNT_MISMATCH
S3=$(pay $AC $AT SYBERPAY); SREF3=$(sql "select external_tx_ref from payment_transactions where order_id='$AI' and status='PENDING'")
chk "failed event recorded, order stays open" "$(hook SYBERPAY $SECRET "$(ev EF-$RUN payment.failed $SREF3 $AC $TOTAL)" | jq -rR 'split(" ")|.[0]|fromjson|.outcome') $(st $AC)" "FAILED_RECORDED AWAITING_PAYMENT"
S4=$(pay $AC $AT SYBERPAY); SREF4=$(sql "select external_tx_ref from payment_transactions where order_id='$AI' and status='PENDING'")
chk "wrong order ref flagged" "$(hook SYBERPAY $SECRET "$(ev EO-$RUN payment.succeeded $SREF4 ATB-0000-0000 $TOTAL)" | jq -rR 'split(" ")|.[0]|fromjson|.outcome')" ORDER_REF_MISMATCH
chk "stock still reserved" "$(stock)" 30/1
GOOD=$(ev EG-$RUN payment.succeeded $SREF4 $AC $TOTAL)
chk "good webhook confirms" "$(hook SYBERPAY $SECRET "$GOOD" | jq -rR 'split(" ")|.[0]|fromjson|.outcome')" CONFIRMED
chk "order PAID_CONFIRMED" "$(st $AC)" PAID_CONFIRMED
chk "payment VERIFIED without human" "$(sql "select status||' '||(verified_by_user_id is null)::text from payment_transactions where external_tx_ref='$SREF4'")" "VERIFIED true"
chk "hold cleared" "$(sql "select reservation_expires_at is null from orders where id='$AI'")" t
chk "audit entry" "$(sql "select count(*) from audit_logs where action='payment.webhook_confirmed' and entity_id=(select id::text from payment_transactions where external_tx_ref='$SREF4')")" 1
chk "WhatsApp approval queued" "$(sql "select count(*) from notifications where order_id='$AI' and event='PAYMENT_APPROVED'")" 1
chk "replayed event is idempotent" "$(hook SYBERPAY $SECRET "$GOOD" | jq -rR 'split(" ")|.[0]|fromjson|.outcome')" DUPLICATE_IGNORED
chk "still one approval message" "$(sql "select count(*) from notifications where order_id='$AI' and event='PAYMENT_APPROVED'")" 1
chk "sweep does not expire a paid order" "$(j -XPOST $BASE/api/internal/sweep -H "x-cron-secret: $CRON_SECRET" >/dev/null; st $AC)" PAID_CONFIRMED
chk "pay-online on paid order 409" "$(code -XPOST $BASE/api/v1/orders/$AC/pay-online -H "$JH" -d "{\"token\":\"$AT\",\"provider\":\"SYBERPAY\"}")" 409
chk "same session, new event id: order already paid -> manual review" "$(hook SYBERPAY $SECRET "$(ev EG2-$RUN payment.succeeded $SREF4 $AC $TOTAL)" | jq -rR 'split(" ")|.[0]|fromjson|.outcome')" NEEDS_MANUAL_REVIEW
chk "paid order flow continues (PREPARE ok)" "$(code -b $disp -XPOST $BASE/api/v1/admin/orders/$AI/transition -H "$JH" -d '{"action":"PREPARE"}')" 200

# Cashi + concurrency + late payment
C=$(mk); CC=$(echo $C | jq -r .trackingCode); CT=$(echo $C | jq -r .trackingToken); CI=$(sql "select id from orders where tracking_code='$CC'")
pay $CC $CT MYCASHI >/dev/null; CREF=$(sql "select external_tx_ref from payment_transactions where order_id='$CI'")
CEV=$(ev EK-$RUN payment.succeeded $CREF $CC $TOTAL)
chk "cashi secret works on cashi route" "$(hook MYCASHI $CASHI_SECRET "$CEV" | jq -rR 'split(" ")|.[0]|fromjson|.outcome')" CONFIRMED
chk "syber secret rejected on cashi route" "$(hook MYCASHI $SECRET "$(ev EK2-$RUN payment.succeeded $CREF $CC $TOTAL)" | awk '{print $NF}')" 401
D=$(mk); DC=$(echo $D | jq -r .trackingCode); DT=$(echo $D | jq -r .trackingToken); DI=$(sql "select id from orders where tracking_code='$DC'")
pay $DC $DT SYBERPAY >/dev/null; DREF=$(sql "select external_tx_ref from payment_transactions where order_id='$DI'")
DEV=$(ev ED-$RUN payment.succeeded $DREF $DC $TOTAL); TS=$(date +%s); SIG=$(printf '%s.%s' "$TS" "$DEV" | openssl dgst -sha256 -hmac $SECRET -hex | sed 's/^.* //')
T=$(mktemp -d)
for i in 1 2 3 4 5; do ( curl -s -XPOST $BASE/api/v1/webhooks/payments/SYBERPAY -H "$JH" -H "x-timestamp: $TS" -H "x-signature: $SIG" -d "$DEV" | jq -r .outcome > $T/$i ) & done; wait
chk "5 concurrent identical webhooks: one CONFIRMED" "$(cat $T/? | grep -c '^CONFIRMED$')" 1
chk "5 concurrent: four ignored" "$(cat $T/? | grep -c '^DUPLICATE_IGNORED$')" 4
chk "exactly one event row" "$(sql "select count(*) from webhook_events where event_id='ED-$RUN'")" 1
# late payment after expiry
E=$(mk); EC=$(echo $E | jq -r .trackingCode); ET=$(echo $E | jq -r .trackingToken); EI=$(sql "select id from orders where tracking_code='$EC'")
pay $EC $ET SYBERPAY >/dev/null; EREF=$(sql "select external_tx_ref from payment_transactions where order_id='$EI'")
sql "update orders set reservation_expires_at=(now() at time zone 'utc') - interval '1 minute' where id='$EI'" >/dev/null
j -XPOST $BASE/api/internal/sweep -H "x-cron-secret: $CRON_SECRET" >/dev/null
chk "order expired and stock released" "$(st $EC)" EXPIRED_CANCELLED
chk "late payment flagged for finance, order stays cancelled" "$(hook SYBERPAY $SECRET "$(ev EL-$RUN payment.succeeded $EREF $EC $TOTAL)" | jq -rR 'split(" ")|.[0]|fromjson|.outcome') $(st $EC)" "NEEDS_MANUAL_REVIEW EXPIRED_CANCELLED"
chk "late payment money recorded as VERIFIED" "$(sql "select status from payment_transactions where external_tx_ref='$EREF'")" VERIFIED
# finance visibility
chk "webhook log anonymous 401" "$(code $BASE/api/v1/admin/webhook-events)" 401
chk "webhook log dispatcher 403" "$(code -b $disp $BASE/api/v1/admin/webhook-events)" 403
chk "attention list has the late payment" "$(j -b $ver "$BASE/api/v1/admin/webhook-events?attention=1" | jq -r '[.events[]|select(.eventId=="EL-'$RUN'")]|length')" 1
chk "attention list excludes confirmed" "$(j -b $ver "$BASE/api/v1/admin/webhook-events?attention=1" | jq -r '[.events[]|select(.eventId=="EG-'$RUN'")]|length')" 0
chk "track page renders online pay button" "$(j "$BASE/track/$DC?token=$DT" | grep -c 'ادفع إلكترونياً')" 0   # DC is paid: no button
F=$(mk); FC=$(echo $F | jq -r .trackingCode); FT=$(echo $F | jq -r .trackingToken)
chk "open order shows online pay button" "$(j "$BASE/track/$FC?token=$FT" | grep -c 'ادفع إلكترونياً')" 1
[ $fail = 0 ] && echo "ALL OK" || { echo "SOME FAILED"; exit 1; }
