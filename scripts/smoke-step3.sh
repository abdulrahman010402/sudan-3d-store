#!/usr/bin/env bash
# Admin CRUD + checkout + inventory lock smoke test. Needs: app running, seeded DB, Redis, jq, psql.
# Usage: BASE=http://localhost:3000 CRON_SECRET=... PGURL=postgresql://store:store@localhost:5432/sudan_store bash scripts/smoke-step3.sh
BASE=${BASE:-http://localhost:3000}; PW=${PW:-ChangeMe!12345}; PGURL=${PGURL:-postgresql://store:store@localhost:5432/sudan_store}
CRON_SECRET=${CRON_SECRET:-dev-cron-secret-change-me}; fail=0
chk() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got $2, want $3)"; fail=1; fi; }
j() { curl -s "$@"; }; code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
sql() { psql "$PGURL" -Atc "$1"; }
JH='content-type: application/json'
login() { curl -s -o /dev/null -c "$1" -XPOST "$BASE/api/v1/auth/login" -H "$JH" -d "{\"phone\":\"$2\",\"password\":\"$PW\"}"; }
own=$(mktemp); disp=$(mktemp); cm=$(mktemp)
login $own 0900000000; login $disp +249900000002; login $cm +249900000003

SLUG="smoke-$RANDOM"
chk "dispatcher cannot create product" "$(code -b $disp -XPOST $BASE/api/v1/admin/products -H "$JH" -d "{\"slug\":\"$SLUG\",\"categorySlug\":\"men-tshirts\",\"titleAr\":\"اختبار\",\"productType\":\"APPAREL\",\"basePriceSdg\":1000}")" 403
chk "invalid product rejected" "$(code -b $cm -XPOST $BASE/api/v1/admin/products -H "$JH" -d '{"slug":"Bad Slug","categorySlug":"men-tshirts"}')" 400
R=$(j -b $cm -XPOST $BASE/api/v1/admin/products -H "$JH" -d "{\"slug\":\"$SLUG\",\"categorySlug\":\"men-tshirts\",\"titleAr\":\"تيشيرت اختبار\",\"productType\":\"APPAREL\",\"basePriceSdg\":1500.50}")
PID=$(echo "$R" | jq -r .id); chk "content manager creates product" "$([ ${#PID} = 36 ] && echo yes)" yes
chk "duplicate slug 409" "$(code -b $cm -XPOST $BASE/api/v1/admin/products -H "$JH" -d "{\"slug\":\"$SLUG\",\"categorySlug\":\"men-tshirts\",\"titleAr\":\"x1\",\"productType\":\"APPAREL\",\"basePriceSdg\":1}")" 409
VR=$(j -b $cm -XPOST $BASE/api/v1/admin/products/$PID/variants -H "$JH" -d "{\"sku\":\"$SLUG-M\",\"size\":\"M\",\"stockQty\":1}")
VID=$(echo "$VR" | jq -r .id); chk "variant created with stock 1" "$(sql "select stock_qty from product_variants where id='$VID'")" 1
chk "duplicate sku 409" "$(code -b $cm -XPOST $BASE/api/v1/admin/products/$PID/variants -H "$JH" -d "{\"sku\":\"$SLUG-M\"}")" 409
chk "product visible in storefront API" "$(j $BASE/api/v1/products/$SLUG | jq -r '.variants[0].available')" 1
chk "audit log has product.create" "$(sql "select count(*) from audit_logs where action='product.create' and entity_id='$PID'")" 1

ATB=$(j $BASE/api/v1/shipping/zones | jq '[.zones[]|select(.cityNameAr=="عطبرة")][0].id')
PSD=$(j $BASE/api/v1/shipping/zones | jq '[.zones[]|select(.cityNameAr=="بورتسودان")][0].id')
order() { echo "{\"items\":[{\"variantId\":\"$VID\",\"qty\":1,\"price\":1}],\"zoneId\":$1,\"paymentPolicy\":\"$2\",\"guestName\":\"زبون\",\"guestPhone\":\"0912345678\",\"addressDetails\":\"قرب السوق\",\"total\":1}"; }

chk "COD outside Atbara rejected 400" "$(code -XPOST $BASE/api/v1/orders -H "$JH" -d "$(order $PSD COD)")" 400
chk "bad guest phone 400" "$(code -XPOST $BASE/api/v1/orders -H "$JH" -d "$(order $ATB COD | jq '.guestPhone="123"')")" 400
chk "stock untouched after rejections" "$(sql "select reserved_qty from product_variants where id='$VID'")" 0

# 10 simultaneous buyers for the last item
tmp=$(mktemp -d)
for i in $(seq 1 10); do ( code -XPOST $BASE/api/v1/orders -H "$JH" -d "$(order $ATB COD)" > $tmp/$i ) & done; wait
chk "10 buyers, 1 item: 1 success" "$(cat $tmp/* | grep -o 201 | wc -l)" 1
chk "10 buyers, 1 item: 9 conflicts" "$(cat $tmp/* | grep -o 409 | wc -l)" 9
chk "reserved_qty is exactly 1" "$(sql "select reserved_qty from product_variants where id='$VID'")" 1
chk "exactly one order exists for it" "$(sql "select count(*) from order_items where variant_id='$VID'")" 1
OC=$(sql "select tracking_code from orders o join sub_orders s on s.order_id=o.id join order_items i on i.sub_order_id=s.id where i.variant_id='$VID'")
chk "COD order status CONFIRMED_COD" "$(sql "select status from orders where tracking_code='$OC'")" CONFIRMED_COD
chk "server price used (not client 1)" "$(sql "select subtotal_sdg from orders where tracking_code='$OC'")" 1500.50
chk "COD order has no expiry" "$(sql "select reservation_expires_at is null from orders where tracking_code='$OC'")" t
chk "stock cannot drop below reserved" "$(code -b $cm -XPATCH $BASE/api/v1/admin/variants/$VID -H "$JH" -d '{"stockQty":0}')" 409
chk "stock increase ok" "$(code -b $cm -XPATCH $BASE/api/v1/admin/variants/$VID -H "$JH" -d '{"stockQty":3}')" 200

# prepaid order + 30 minute expiry
R=$(j -XPOST $BASE/api/v1/orders -H "$JH" -d "$(order $PSD PREPAID_FULL)")
PC=$(echo "$R" | jq -r .trackingCode); TK=$(echo "$R" | jq -r .trackingToken)
chk "prepaid order AWAITING_PAYMENT" "$(echo "$R" | jq -r .status)" AWAITING_PAYMENT
chk "prepaid total = subtotal + zone fee" "$(echo "$R" | jq '.totalSdg == (.subtotalSdg + .shippingFeeSdg)')" true
chk "expiry about 30 minutes ahead" "$(sql "select extract(epoch from reservation_expires_at - (now() at time zone 'utc'))::int between 1700 and 1801 from orders where tracking_code='$PC'")" t
chk "redis holds the reservation" "$(redis-cli exists reservation:$PC 2>/dev/null || echo na)" 1
chk "reserved_qty now 2" "$(sql "select reserved_qty from product_variants where id='$VID'")" 2
chk "track with token 200" "$(code "$BASE/api/v1/orders/track/$PC?token=$TK")" 200
chk "track wrong token 404" "$(code "$BASE/api/v1/orders/track/$PC?token=nope")" 404
chk "track wrong code 404" "$(code "$BASE/api/v1/orders/track/SD-NOPE?token=$TK")" 404
chk "track page renders" "$(code "$BASE/track/$PC?token=$TK")" 200
chk "sweep without secret 403" "$(code -XPOST $BASE/api/internal/sweep)" 403
chk "sweep before expiry releases nothing" "$(j -XPOST $BASE/api/internal/sweep -H "x-cron-secret: $CRON_SECRET" | jq '.released|length')" 0
sql "update orders set reservation_expires_at = (now() at time zone 'utc') - interval '1 minute' where tracking_code='$PC'" >/dev/null
chk "sweep releases expired order" "$(j -XPOST $BASE/api/internal/sweep -H "x-cron-secret: $CRON_SECRET" | jq -r '.released[0]')" "$PC"
chk "order EXPIRED_CANCELLED" "$(sql "select status from orders where tracking_code='$PC'")" EXPIRED_CANCELLED
chk "stock returned (reserved back to 1)" "$(sql "select reserved_qty from product_variants where id='$VID'")" 1
chk "second sweep releases nothing" "$(j -XPOST $BASE/api/internal/sweep -H "x-cron-secret: $CRON_SECRET" | jq '.released|length')" 0
chk "redis key gone" "$(redis-cli exists reservation:$PC 2>/dev/null || echo na)" 0

# phone case needs a model server-side
CASE=$(j $BASE/api/v1/products/shockproof-case-iphone-15 | jq -r '.variants[0].id')
chk "case order without model 422" "$(code -XPOST $BASE/api/v1/orders -H "$JH" -d "{\"items\":[{\"variantId\":\"$CASE\",\"qty\":1}],\"zoneId\":$ATB,\"paymentPolicy\":\"COD\",\"guestName\":\"زبون\",\"guestPhone\":\"0912345678\",\"addressDetails\":\"قرب السوق\"}")" 422

# staff management
chk "content mgr cannot list staff" "$(code -b $cm $BASE/api/v1/admin/staff)" 403
PH="+2499$(printf '%08d' $RANDOM)"
R=$(j -b $own -XPOST $BASE/api/v1/admin/staff -H "$JH" -d "{\"fullName\":\"موظف اختبار\",\"phone\":\"$PH\",\"role\":\"VERIFIER\",\"password\":\"long-enough-pass-1\"}")
SID=$(echo "$R" | jq -r .id); chk "owner creates staff" "$([ ${#SID} = 36 ] && echo yes)" yes
chk "short password rejected" "$(code -b $own -XPOST $BASE/api/v1/admin/staff -H "$JH" -d '{"fullName":"قصير","phone":"0911111111","role":"VERIFIER","password":"short"}')" 400
st=$(mktemp); curl -s -o /dev/null -c $st -XPOST $BASE/api/v1/auth/login -H "$JH" -d "{\"phone\":\"$PH\",\"password\":\"long-enough-pass-1\"}"
chk "new staff can log in" "$(code -b $st $BASE/api/v1/auth/me)" 200
chk "role change ok" "$(code -b $own -XPATCH $BASE/api/v1/admin/staff/$SID -H "$JH" -d '{"role":"DISPATCHER"}')" 200
chk "role change kills their sessions" "$(code -b $st $BASE/api/v1/auth/me)" 401
chk "deactivate ok" "$(code -b $own -XPATCH $BASE/api/v1/admin/staff/$SID -H "$JH" -d '{"isActive":false}')" 200
chk "deactivated cannot log in" "$(code -XPOST $BASE/api/v1/auth/login -H "$JH" -d "{\"phone\":\"$PH\",\"password\":\"long-enough-pass-1\"}")" 401
OWNID=$(j -b $own $BASE/api/v1/auth/me | jq -r .id)
chk "owner cannot demote self" "$(code -b $own -XPATCH $BASE/api/v1/admin/staff/$OWNID -H "$JH" -d '{"role":"VERIFIER"}')" 409
chk "admin pages render" "$(code -b $own $BASE/dashboard/products)$(code -b $own $BASE/dashboard/products/$PID)$(code -b $own $BASE/dashboard/staff)$(code $BASE/checkout)" 200200200200
exit $fail
