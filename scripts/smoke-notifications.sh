#!/usr/bin/env bash
# Step 4 smoke: WhatsApp outbox. Needs TWO app instances on the same DB:
#   BASE        WHATSAPP_MODE=manual
#   BASE_CLOUD  WHATSAPP_MODE=cloud, WHATSAPP_API_BASE=http://localhost:4010, WHATSAPP_PHONE_NUMBER_ID=111, WHATSAPP_TOKEN=test-token
# and `node scripts/mock-whatsapp.mjs` running (log: WA_MOCK_LOG, default /tmp/wa-mock.log).
BASE=${BASE:-http://localhost:3100}; BASE_CLOUD=${BASE_CLOUD:-http://localhost:3101}; PW=${PW:-ChangeMe!12345}
PGURL=${PGURL:-postgresql://store:store@localhost:5432/sudan_store}; LOG=${WA_MOCK_LOG:-/tmp/wa-mock.log}; CRON_SECRET=${CRON_SECRET:-dev-cron-secret-change-me}; fail=0
chk() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got $2, want $3)"; fail=1; fi; }
j() { curl -s "$@"; }; code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
sql() { psql "$PGURL" -Atc "$1"; }; JH='content-type: application/json'
login() { curl -s -o /dev/null -c "$1" -XPOST "$BASE/api/v1/auth/login" -H "$JH" -d "{\"phone\":\"$2\",\"password\":\"$PW\"}"; }
own=$(mktemp); ver=$(mktemp); disp=$(mktemp); cm=$(mktemp)
login $own 0900000000; login $ver +249900000001; login $disp +249900000002; login $cm +249900000003
T=$(mktemp -d); RUN=$RANDOM$RANDOM; SLUG="wa-$RUN"; touch $LOG
sql "update notifications set status='SENT' where status='PENDING'" >/dev/null   # dev DB hygiene: drain older rows so the batch is ours
PID=$(j -b $cm -XPOST $BASE/api/v1/admin/products -H "$JH" -d "{\"slug\":\"$SLUG\",\"categorySlug\":\"men-tshirts\",\"titleAr\":\"واتساب\",\"productType\":\"APPAREL\",\"basePriceSdg\":1000}" | jq -r .id)
VID=$(j -b $cm -XPOST $BASE/api/v1/admin/products/$PID/variants -H "$JH" -d "{\"sku\":\"$SLUG-M\",\"stockQty\":50}" | jq -r .id)
ATB=$(j $BASE/api/v1/shipping/zones | jq '[.zones[]|select(.cityNameAr=="عطبرة")][0].id'); PSD=$(j $BASE/api/v1/shipping/zones | jq '[.zones[]|select(.cityNameAr=="بورتسودان")][0].id')
mk() { j -XPOST $1/api/v1/orders -H "$JH" -d "{\"items\":[{\"variantId\":\"$VID\",\"qty\":1}],\"zoneId\":$2,\"paymentPolicy\":\"$3\",\"guestName\":\"زبون\",\"guestPhone\":\"${4:-0912345678}\",\"addressDetails\":\"قرب السوق\"}"; }
oid() { sql "select id from orders where tracking_code='$1'"; }
evs() { sql "select coalesce(string_agg(event||':'||status,',' order by created_at,event),'') from notifications where order_id='$(oid $1)'"; }
sweep() { j -XPOST $1/api/internal/sweep -H "x-cron-secret: $CRON_SECRET"; }
tr() { code -b $disp -XPOST $BASE/api/v1/admin/orders/$1/transition -H "$JH" -d "$2"; }

# ---- manual mode
A=$(mk $BASE $ATB COD); AC=$(echo $A | jq -r .trackingCode); AT=$(echo $A | jq -r .trackingToken); AI=$(oid $AC)
chk "ORDER_CREATED queued PENDING" "$(evs $AC)" "ORDER_CREATED:PENDING"
chk "recipient normalised +249" "$(sql "select to_phone from notifications where order_id='$AI'")" +249912345678
chk "message has tracking code" "$(sql "select body like '%$AC%' from notifications where order_id='$AI'")" t
chk "message has the secret tracking link" "$(sql "select body like '%/track/$AC?token=$AT%' from notifications where order_id='$AI'")" t
chk "manual mode: sweep sends nothing" "$(sweep $BASE | jq -r '.notifications.mode+" "+(.notifications.sent|tostring)')" "manual 0"
chk "outbox anonymous 401" "$(code $BASE/api/v1/admin/notifications)" 401
chk "outbox content mgr 403" "$(code -b $cm $BASE/api/v1/admin/notifications)" 403
L=$(j -b $ver "$BASE/api/v1/admin/notifications?status=PENDING")
chk "outbox shows mode manual" "$(echo $L | jq -r .mode)" manual
chk "wa.me link built" "$(echo $L | jq -r '.notifications[]|select(.trackingCode=="'$AC'").waLink' | cut -c1-35)" "https://wa.me/249912345678?text=%D9"
NID=$(sql "select id from notifications where order_id='$AI'")
chk "verifier cannot mark sent 403" "$(code -b $ver -XPOST $BASE/api/v1/admin/notifications/$NID/sent)" 403
chk "dispatcher marks sent 200" "$(code -b $disp -XPOST $BASE/api/v1/admin/notifications/$NID/sent)" 200
chk "second mark 409" "$(code -b $disp -XPOST $BASE/api/v1/admin/notifications/$NID/sent)" 409
chk "token hidden after sent" "$(sql "select body like '%token=[hidden]%' and body not like '%$AT%' from notifications where id='$NID'")" t
chk "manual send audited" "$(sql "select count(*) from audit_logs where entity_id='$NID' and action='notification.manual_sent'")" 1
chk "dashboard page renders" "$(code -b $disp $BASE/dashboard/notifications)" 200
# fulfilment events
tr $AI '{"action":"PREPARE"}' >/dev/null; code -b $disp -XPOST $BASE/api/v1/admin/orders/$AI/shipment -F courierName=أحمد >/dev/null
chk "prepare + out-for-delivery queued" "$(sql "select string_agg(event,',' order by event) from notifications where order_id='$AI' and status='PENDING'")" "ORDER_OUT_FOR_DELIVERY,ORDER_PREPARING"
tr $AI '{"action":"DELIVERY_FAILED"}' >/dev/null
code -b $disp -XPOST $BASE/api/v1/admin/orders/$AI/shipment -F courierName=أحمد >/dev/null
chk "redispatch queues a second out-for-delivery" "$(sql "select count(*) from notifications where order_id='$AI' and event='ORDER_OUT_FOR_DELIVERY'")" 2
tr $AI '{"action":"DELIVER"}' >/dev/null
chk "delivered queued once" "$(sql "select count(*) from notifications where order_id='$AI' and event='ORDER_DELIVERED'")" 1
chk "failed transition queues nothing" "$(tr $AI '{"action":"DELIVER"}') $(sql "select count(*) from notifications where order_id='$AI' and event='ORDER_DELIVERED'")" "409 1"

# ---- cloud mode (automatic)
sql "update notifications set status='SENT' where status='PENDING'" >/dev/null
: > $LOG
B=$(mk $BASE_CLOUD $PSD PREPAID_FULL); BC=$(echo $B | jq -r .trackingCode); BT=$(echo $B | jq -r .trackingToken); BI=$(oid $BC)
chk "cloud: sweep sends" "$(sweep $BASE_CLOUD | jq -r '.notifications.mode')" cloud_api
chk "cloud: row SENT with provider id" "$(sql "select status||' '||(provider_message_id like 'wamid.%')::text from notifications where order_id='$BI'")" "SENT true"
chk "cloud: mock received it once, digits only" "$(grep -c "\"to\":\"249912345678\".*$BC" $LOG)" 1
chk "cloud: mock saw the real token link" "$(grep -c "token=$BT" $LOG)" 1
chk "cloud: stored body no longer has token" "$(sql "select body like '%$BT%' from notifications where order_id='$BI'")" f
sweep $BASE_CLOUD >/dev/null
chk "cloud: second sweep does not resend" "$(grep -c "$BC" $LOG)" 1
# payment events
{ printf '\x89PNG\r\n\x1a\n'; head -c 64 /dev/urandom; } > $T/r.png
chk "proof 201" "$(code -XPOST $BASE_CLOUD/api/v1/orders/$BC/payment-proof -F token=$BT -F provider=BANKAK -F txRef=WA$RUN -F senderName=محمد -F receipt=@$T/r.png)" 201
PB=$(sql "select id from payment_transactions where order_id='$BI'")
chk "reject with reason 200" "$(code -b $ver -XPATCH $BASE/api/v1/admin/payments/$PB/verify -H "$JH" -d '{"decision":"REJECT","reason":"المبلغ ناقص"}')" 200
sweep $BASE_CLOUD >/dev/null
chk "cloud: received + rejected sent" "$(sql "select string_agg(event||':'||status,',' order by event) from notifications where order_id='$BI' and event<>'ORDER_CREATED'")" "PAYMENT_RECEIVED:SENT,PAYMENT_REJECTED:SENT"
chk "rejection message carries the reason" "$(grep -c 'المبلغ ناقص' $LOG)" 1
chk "reupload 201" "$(code -XPOST $BASE_CLOUD/api/v1/orders/$BC/payment-proof -F token=$BT -F provider=BANKAK -F txRef=WA$RUN -F senderName=محمد -F receipt=@$T/r.png)" 201
code -b $ver -XPATCH $BASE/api/v1/admin/payments/$PB/verify -H "$JH" -d '{"decision":"APPROVE"}' >/dev/null
sweep $BASE_CLOUD >/dev/null
chk "approved sent, two PAYMENT_RECEIVED rows" "$(sql "select count(*) filter (where event='PAYMENT_APPROVED' and status='SENT')||' '||count(*) filter (where event='PAYMENT_RECEIVED') from notifications where order_id='$BI'")" "1 2"
# failures and retry
F=$(mk $BASE_CLOUD $ATB COD 0900000000); FC=$(echo $F | jq -r .trackingCode); FI=$(oid $FC)
sweep $BASE_CLOUD >/dev/null
chk "outage: still PENDING, attempt 1, error kept" "$(sql "select status||' '||attempts||' '||(last_error like '%500%')::text from notifications where order_id='$FI'")" "PENDING 1 true"
chk "outage: backoff pushes next attempt into the future" "$(sql "select next_attempt_at > (now() at time zone 'utc') from notifications where order_id='$FI'")" t
chk "order itself unaffected by the outage" "$(sql "select status from orders where id='$FI'")" CONFIRMED_COD
sql "update notifications set next_attempt_at=(now() at time zone 'utc') - interval '1 minute', attempts=4 where order_id='$FI'" >/dev/null
sweep $BASE_CLOUD >/dev/null
chk "fifth failure -> FAILED" "$(sql "select status||' '||attempts from notifications where order_id='$FI'")" "FAILED 5"
FN=$(sql "select id from notifications where order_id='$FI'")
chk "failed row visible with wa.me fallback" "$(j -b $ver "$BASE/api/v1/admin/notifications?status=FAILED" | jq -r '.notifications[]|select(.id=="'$FN'").waLink|startswith("https://wa.me/")')" true
chk "retry 200" "$(code -b $disp -XPOST $BASE/api/v1/admin/notifications/$FN/retry)" 200
chk "retry again 409 (not failed)" "$(code -b $disp -XPOST $BASE/api/v1/admin/notifications/$FN/retry)" 409
chk "retried row is PENDING attempts 0" "$(sql "select status||' '||attempts from notifications where id='$FN'")" "PENDING 0"
chk "FAILED row can be sent by hand" "$(sql "update notifications set status='FAILED' where id='$FN'" >/dev/null; code -b $disp -XPOST $BASE/api/v1/admin/notifications/$FN/sent)" 200
# concurrent dispatchers
G=$(mk $BASE_CLOUD $ATB COD); GC=$(echo $G | jq -r .trackingCode)
: > $LOG
( sweep $BASE_CLOUD >/dev/null ) & ( sweep $BASE_CLOUD >/dev/null ) & ( sweep $BASE_CLOUD >/dev/null ) & wait
chk "concurrent sweeps: message sent exactly once" "$(grep -c "$GC" $LOG)" 1
[ $fail = 0 ] && echo "ALL OK" || { echo "SOME FAILED"; exit 1; }
