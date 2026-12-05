#!/usr/bin/env bash
# Manual payment flow + finance queue smoke test. Needs: app (cwd apps/web for STORAGE_DIR), seeded DB, Redis, jq, psql.
# Usage: STORAGE=apps/web/storage-private BASE=http://localhost:3000 bash scripts/smoke-payments.sh
BASE=${BASE:-http://localhost:3000}; PW=${PW:-ChangeMe!12345}; PGURL=${PGURL:-postgresql://store:store@localhost:5432/sudan_store}
STORAGE=${STORAGE:-apps/web/storage-private}; CRON_SECRET=${CRON_SECRET:-dev-cron-secret-change-me}; fail=0
chk() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got $2, want $3)"; fail=1; fi; }
j() { curl -s "$@"; }; code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
sql() { psql "$PGURL" -Atc "$1"; }; JH='content-type: application/json'
login() { curl -s -o /dev/null -c "$1" -XPOST "$BASE/api/v1/auth/login" -H "$JH" -d "{\"phone\":\"$2\",\"password\":\"$PW\"}"; }
own=$(mktemp); ver=$(mktemp); disp=$(mktemp); cm=$(mktemp)
login $own 0900000000; login $ver +249900000001; login $disp +249900000002; login $cm +249900000003
T=$(mktemp -d)
png() { # unique valid PNG header + random tail
  { printf '\x89PNG\r\n\x1a\n'; head -c 64 /dev/urandom; } > "$1"; }
png $T/a.png; png $T/b.png; cp $T/a.png $T/a_copy.png
head -c 6000000 /dev/zero > $T/big.png; printf '\x89PNG\r\n\x1a\n' | dd of=$T/big.png conv=notrunc 2>/dev/null
echo "just text, not an image" > $T/fake.png

RUN=$RANDOM$RANDOM; SLUG="pay-$RUN"
PID=$(j -b $cm -XPOST $BASE/api/v1/admin/products -H "$JH" -d "{\"slug\":\"$SLUG\",\"categorySlug\":\"men-tshirts\",\"titleAr\":\"دفع اختبار\",\"productType\":\"APPAREL\",\"basePriceSdg\":1000}" | jq -r .id)
VID=$(j -b $cm -XPOST $BASE/api/v1/admin/products/$PID/variants -H "$JH" -d "{\"sku\":\"$SLUG-M\",\"stockQty\":10}" | jq -r .id)
PSD=$(j $BASE/api/v1/shipping/zones | jq '[.zones[]|select(.cityNameAr=="بورتسودان")][0].id')
mk() { j -XPOST $BASE/api/v1/orders -H "$JH" -d "{\"items\":[{\"variantId\":\"$VID\",\"qty\":1}],\"zoneId\":$PSD,\"paymentPolicy\":\"PREPAID_FULL\",\"guestName\":\"زبون\",\"guestPhone\":\"0912345678\",\"addressDetails\":\"قرب السوق\"}"; }
A=$(mk); AC=$(echo $A | jq -r .trackingCode); AT=$(echo $A | jq -r .trackingToken)
B=$(mk); BC=$(echo $B | jq -r .trackingCode); BT=$(echo $B | jq -r .trackingToken)
C=$(mk); CC=$(echo $C | jq -r .trackingCode); CT=$(echo $C | jq -r .trackingToken)
proof() { # code token provider ref file
  curl -s -o /dev/null -w '%{http_code}' -XPOST "$BASE/api/v1/orders/$1/payment-proof" -F token=$2 -F provider=$3 -F "txRef=$4" -F senderName="محمد أحمد" -F receipt=@$5; }

chk "payment methods list (4 providers)" "$(j $BASE/api/v1/payment-methods | jq '.methods|length')" 4
chk "proof wrong token 404" "$(proof $AC nope BANKAK TX$RUN $T/a.png)" 404
chk "non-image rejected 415" "$(proof $AC $AT BANKAK TX$RUN $T/fake.png)" 415
chk "6MB file rejected 413" "$(proof $AC $AT BANKAK TX$RUN $T/big.png)" 413
chk "unknown provider 400" "$(proof $AC $AT PAYPAL TX$RUN $T/a.png)" 400
chk "short tx ref 400" "$(proof $AC $AT BANKAK 12 $T/a.png)" 400
chk "COD-less prepaid still awaiting" "$(sql "select status from orders where tracking_code='$AC'")" AWAITING_PAYMENT
chk "valid proof 201" "$(proof $AC $AT BANKAK "bk-$RUN 5678" $T/a.png)" 201
chk "order is PAYMENT_UNDER_REVIEW" "$(sql "select status from orders where tracking_code='$AC'")" PAYMENT_UNDER_REVIEW
chk "30 min hold stopped (expiry null)" "$(sql "select reservation_expires_at is null from orders where tracking_code='$AC'")" t
chk "ref stored normalised" "$(sql "select external_tx_ref from payment_transactions p join orders o on o.id=p.order_id where o.tracking_code='$AC'")" BK${RUN}5678
KEY=$(sql "select receipt_image_key from payment_transactions p join orders o on o.id=p.order_id where o.tracking_code='$AC'")
chk "receipt stored on private disk" "$([ -f "$STORAGE/$KEY" ] && echo yes)" yes
chk "second proof on same order 409" "$(proof $AC $AT BANKAK OTHER$RUN $T/b.png)" 409
chk "replay: same ref (other spelling) on order B 409" "$(proof $BC $BT BANKAK "BK-$RUN-5678" $T/b.png)" 409
chk "same ref, other provider is a different transfer" "$(proof $BC $BT OCASH "BK-$RUN-5678" $T/a_copy.png)" 201
chk "identical image on another order flagged" "$(sql "select duplicate_of_tx_id is not null from payment_transactions p join orders o on o.id=p.order_id where o.tracking_code='$BC'")" t
chk "unpaid-looking sweep leaves under-review orders alone" "$(j -XPOST $BASE/api/internal/sweep -H "x-cron-secret: $CRON_SECRET" | jq '[.released[]|select(.=="'$AC'" or .=="'$BC'")]|length')" 0
# two concurrent proofs using the same ref on different orders
D=$(mk); DC=$(echo $D | jq -r .trackingCode); DT=$(echo $D | jq -r .trackingToken)
E=$(mk); EC=$(echo $E | jq -r .trackingCode); ET=$(echo $E | jq -r .trackingToken)
png $T/d.png; png $T/e.png
( proof $DC $DT FAWRY RACE-$RUN $T/d.png > $T/r1 ) & ( proof $EC $ET FAWRY RACE-$RUN $T/e.png > $T/r2 ) & wait
chk "concurrent same-ref: exactly one 201" "$(cat $T/r1 $T/r2 | grep -o 201 | wc -l)" 1
chk "concurrent same-ref: exactly one 409" "$(cat $T/r1 $T/r2 | grep -o 409 | wc -l)" 1

# the order that lost the race stays awaiting payment; use the winner (W*) for the rest, and the loser (L*) for the cancel test
if [ "$(sql "select status from orders where tracking_code='$DC'")" = PAYMENT_UNDER_REVIEW ]; then WC=$DC; LC=$EC; LT=$ET; else WC=$EC; LC=$DC; LT=$DT; fi
# finance queue + permissions
chk "queue anonymous 401" "$(code $BASE/api/v1/admin/payments)" 401
chk "queue content mgr 403" "$(code -b $cm $BASE/api/v1/admin/payments)" 403
chk "queue verifier 200" "$(code -b $ver $BASE/api/v1/admin/payments)" 200
Q=$(j -b $ver $BASE/api/v1/admin/payments)
PA=$(echo "$Q" | jq -r '.payments[]|select(.order.trackingCode=="'$AC'").id'); PB=$(echo "$Q" | jq -r '.payments[]|select(.order.trackingCode=="'$BC'").id')
chk "queue shows duplicate-image flag for B" "$(echo "$Q" | jq -r '.payments[]|select(.order.trackingCode=="'$BC'").duplicateOfTxId != null')" true
chk "queue oldest first" "$(echo "$Q" | jq '[.payments[].submittedAt]|.==sort')" true
chk "dispatcher cannot view receipt" "$(code -b $disp $BASE/api/v1/admin/payments/$PA/receipt)" 403
URL=$(j -b $ver $BASE/api/v1/admin/payments/$PA/receipt | jq -r .url)
chk "signed receipt URL serves image" "$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$BASE$URL")" "200 image/png"
chk "tampered signature 403" "$(code "$BASE${URL%?}0")" 403
chk "expired signature 403" "$(code "$BASE/api/v1/files/$KEY?exp=1&sig=abc")" 403
chk "no signature 403" "$(code "$BASE/api/v1/files/$KEY")" 403
chk "path traversal blocked" "$(code "$BASE/api/v1/files/..%2F..%2F.env?exp=9999999999&sig=x")" 403
chk "dispatcher cannot decide 403" "$(code -b $disp -XPATCH $BASE/api/v1/admin/payments/$PA/verify -H "$JH" -d '{"decision":"APPROVE"}')" 403
chk "reject without reason 400" "$(code -b $ver -XPATCH $BASE/api/v1/admin/payments/$PB/verify -H "$JH" -d '{"decision":"REJECT"}')" 400
chk "reject with reason 200" "$(code -b $ver -XPATCH $BASE/api/v1/admin/payments/$PB/verify -H "$JH" -d '{"decision":"REJECT","reason":"المبلغ ناقص"}')" 200
chk "order B PAYMENT_REJECTED" "$(sql "select status from orders where tracking_code='$BC'")" PAYMENT_REJECTED
chk "reject hold ~60 min" "$(sql "select extract(epoch from reservation_expires_at-(now() at time zone 'utc'))::int between 3500 and 3601 from orders where tracking_code='$BC'")" t
chk "track shows rejection reason" "$(j "$BASE/api/v1/orders/track/$BC?token=$BT" | jq -r '.payments[]|select(.status=="REJECTED").rejectionReason')" "المبلغ ناقص"
chk "re-upload after rejection (same ref) 201" "$(proof $BC $BT OCASH "BK-$RUN-5678" $T/b.png)" 201
chk "order B back under review" "$(sql "select status from orders where tracking_code='$BC'")" PAYMENT_UNDER_REVIEW
PB=$(sql "select p.id from payment_transactions p join orders o on o.id=p.order_id where o.tracking_code='$BC' and p.provider='OCASH'")
# concurrent approvals: exactly one wins
( code -b $ver -XPATCH $BASE/api/v1/admin/payments/$PA/verify -H "$JH" -d '{"decision":"APPROVE"}' > $T/c1 ) & ( code -b $own -XPATCH $BASE/api/v1/admin/payments/$PA/verify -H "$JH" -d '{"decision":"APPROVE"}' > $T/c2 ) & wait
chk "concurrent approvals: one 200" "$(cat $T/c1 $T/c2 | grep -o 200 | wc -l)" 1
chk "concurrent approvals: one 409" "$(cat $T/c1 $T/c2 | grep -o 409 | wc -l)" 1
chk "order A PAID_CONFIRMED" "$(sql "select status from orders where tracking_code='$AC'")" PAID_CONFIRMED
chk "payment A VERIFIED with verifier+time" "$(sql "select status='VERIFIED' and verified_by_user_id is not null and verified_at is not null from payment_transactions where id='$PA'")" t
chk "approve B 200" "$(code -b $own -XPATCH $BASE/api/v1/admin/payments/$PB/verify -H "$JH" -d '{"decision":"APPROVE"}')" 200
chk "deciding twice 409" "$(code -b $own -XPATCH $BASE/api/v1/admin/payments/$PB/verify -H "$JH" -d '{"decision":"REJECT","reason":"سبب"}')" 409
chk "audit: approve+reject+receipt_view recorded" "$(sql "select count(distinct action) from audit_logs where action in ('payment.approve','payment.reject','payment.receipt_view','payment.submit') and created_at > (now() at time zone 'utc') - interval '1 hour'")" 4
chk "proof on a paid order 409" "$(proof $AC $AT BANKAK LATE1$RUN $T/b.png)" 409

# rejected and never re-uploaded -> cancelled and stock freed
PD=$(sql "select p.id from payment_transactions p join orders o on o.id=p.order_id where o.tracking_code='$WC'")
code -b $ver -XPATCH $BASE/api/v1/admin/payments/$PD/verify -H "$JH" -d '{"decision":"REJECT","reason":"صورة غير واضحة"}' >/dev/null
RES0=$(sql "select reserved_qty from product_variants where id='$VID'")
sql "update orders set reservation_expires_at=(now() at time zone 'utc')-interval '1 minute' where tracking_code='$WC'" >/dev/null
chk "sweep cancels stale rejected order" "$(j -XPOST $BASE/api/internal/sweep -H "x-cron-secret: $CRON_SECRET" | jq -r '[.released[]|select(.=="'$WC'")]|length')" 1
chk "rejected order became CANCELLED" "$(sql "select status from orders where tracking_code='$WC'")" CANCELLED
chk "its stock was released" "$(sql "select reserved_qty from product_variants where id='$VID'")" "$((RES0-1))"
chk "late receipt on cancelled order 409" "$(proof $WC $([ $WC = $DC ] && echo $DT || echo $ET) FAWRY LATE2$RUN $T/d.png)" 409

# payment accounts: owner only
chk "verifier cannot edit accounts 403" "$(code -b $ver -XPATCH $BASE/api/v1/admin/payment-accounts/BANKAK -H "$JH" -d '{"accountNumber":"1234567"}')" 403
chk "verifier cannot list accounts 403" "$(code -b $ver $BASE/api/v1/admin/payment-accounts)" 403
chk "owner updates account 200" "$(code -b $own -XPATCH $BASE/api/v1/admin/payment-accounts/FAWRY -H "$JH" -d '{"accountNumber":"PLACEHOLDER-0000"}')" 200
chk "placeholder stays flagged when number is placeholder" "$(sql "select is_placeholder from payment_accounts where provider='FAWRY'")" t
chk "pages render" "$(code -b $ver $BASE/dashboard/payments)$(code -b $own $BASE/dashboard/settings)$(code -b $ver $BASE/dashboard/settings)$(code "$BASE/track/$AC?token=$AT")" 200200307200
exit $fail
