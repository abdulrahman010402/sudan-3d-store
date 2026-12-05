#!/usr/bin/env bash
# Step 3 smoke: fulfilment state machine, shipments, waybills, stock commit/restock. Needs app, seeded DB, Redis, jq, psql.
BASE=${BASE:-http://localhost:3000}; PW=${PW:-ChangeMe!12345}; PGURL=${PGURL:-postgresql://store:store@localhost:5432/sudan_store}; fail=0
chk() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got $2, want $3)"; fail=1; fi; }
j() { curl -s "$@"; }; code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
sql() { psql "$PGURL" -Atc "$1"; }; JH='content-type: application/json'
login() { curl -s -o /dev/null -c "$1" -XPOST "$BASE/api/v1/auth/login" -H "$JH" -d "{\"phone\":\"$2\",\"password\":\"$PW\"}"; }
own=$(mktemp); ver=$(mktemp); disp=$(mktemp); cm=$(mktemp)
login $own 0900000000; login $ver +249900000001; login $disp +249900000002; login $cm +249900000003
T=$(mktemp -d); RUN=$RANDOM$RANDOM; SLUG="ship-$RUN"
{ printf '\x89PNG\r\n\x1a\n'; head -c 64 /dev/urandom; } > $T/wb.png; { printf '\x89PNG\r\n\x1a\n'; head -c 64 /dev/urandom; } > $T/rc.png
echo "not an image" > $T/fake.png
PID=$(j -b $cm -XPOST $BASE/api/v1/admin/products -H "$JH" -d "{\"slug\":\"$SLUG\",\"categorySlug\":\"men-tshirts\",\"titleAr\":\"شحن اختبار\",\"productType\":\"APPAREL\",\"basePriceSdg\":1000}" | jq -r .id)
VID=$(j -b $cm -XPOST $BASE/api/v1/admin/products/$PID/variants -H "$JH" -d "{\"sku\":\"$SLUG-M\",\"stockQty\":20}" | jq -r .id)
ATB=$(j $BASE/api/v1/shipping/zones | jq '[.zones[]|select(.cityNameAr=="عطبرة")][0].id')
PSD=$(j $BASE/api/v1/shipping/zones | jq '[.zones[]|select(.cityNameAr=="بورتسودان")][0].id')
mk() { j -XPOST $BASE/api/v1/orders -H "$JH" -d "{\"items\":[{\"variantId\":\"$VID\",\"qty\":2}],\"zoneId\":$1,\"paymentPolicy\":\"$2\",\"guestName\":\"زبون\",\"guestPhone\":\"0912345678\",\"addressDetails\":\"قرب السوق\"}"; }
oid() { sql "select id from orders where tracking_code='$1'"; }
st() { sql "select status from orders where tracking_code='$1'"; }
stock() { sql "select stock_qty||'/'||reserved_qty from product_variants where id='$VID'"; }
tr() { code -b $1 -XPOST $BASE/api/v1/admin/orders/$2/transition -H "$JH" -d "$3"; }
local_ship() { code -b $1 -XPOST $BASE/api/v1/admin/orders/$2/shipment -F courierName="أحمد المندوب" -F courierPhone=0911111111; }
inter_ship() { code -b $1 -XPOST $BASE/api/v1/admin/orders/$2/shipment -F carrierType=INTERCITY_BUS -F carrierName="بص النيل" -F waybillNumber=W$RUN -F driverOrOfficePhone=0922222222 -F expectedArrival=2030-01-05 ${3:+-F waybill=@$3}; }

# ---- COD Atbara full flow
chk "start stock/reserved" "$(stock)" 20/0
A=$(mk $ATB COD); AC=$(echo $A | jq -r .trackingCode); AT=$(echo $A | jq -r .trackingToken); AI=$(oid $AC)
chk "COD reserved" "$(stock)" 20/2
chk "orders list anonymous 401" "$(code $BASE/api/v1/admin/orders)" 401
chk "orders list content mgr 403" "$(code -b $cm $BASE/api/v1/admin/orders)" 403
chk "orders list verifier 200" "$(code -b $ver $BASE/api/v1/admin/orders)" 200
chk "order detail has it" "$(j -b $disp $BASE/api/v1/admin/orders/$AI | jq -r .trackingCode)" $AC
chk "verifier cannot PREPARE 403" "$(tr $ver $AI '{"action":"PREPARE"}')" 403
chk "cannot DELIVER before shipping 409" "$(tr $disp $AI '{"action":"DELIVER"}')" 409
chk "dispatcher PREPARE 200" "$(tr $disp $AI '{"action":"PREPARE"}')" 200
chk "PREPARING" "$(st $AC)" PREPARING
chk "double PREPARE 409" "$(tr $disp $AI '{"action":"PREPARE"}')" 409
chk "verifier cannot ship 403" "$(local_ship $ver $AI)" 403
chk "intercity dispatch on Zone A order 400" "$(inter_ship $disp $AI $T/wb.png)" 400
chk "dispatcher local dispatch 201" "$(local_ship $disp $AI)" 201
chk "OUT_FOR_LOCAL_DELIVERY" "$(st $AC)" OUT_FOR_LOCAL_DELIVERY
chk "stock committed at dispatch" "$(stock)" 18/0
chk "second dispatch 409" "$(local_ship $disp $AI)" 409
chk "track shows courier" "$(j "$BASE/api/v1/orders/track/$AC?token=$AT" | jq -r '.shipments[0].carrierName')" "أحمد المندوب"
chk "DELIVER 200" "$(tr $disp $AI '{"action":"DELIVER"}')" 200
chk "DELIVERED" "$(st $AC)" DELIVERED
chk "COD payment VERIFIED on delivery" "$(sql "select string_agg(status::text,',') from payment_transactions where order_id='$AI'")" VERIFIED
chk "stock stays committed" "$(stock)" 18/0
chk "double DELIVER 409" "$(tr $disp $AI '{"action":"DELIVER"}')" 409
chk "audit history recorded" "$(j -b $own $BASE/api/v1/admin/orders/$AI | jq '.history|length>=3')" true

# ---- Zone B prepaid with waybill
B=$(mk $PSD PREPAID_FULL); BC=$(echo $B | jq -r .trackingCode); BT=$(echo $B | jq -r .trackingToken); BI=$(oid $BC)
chk "PREPARE before payment 409" "$(tr $disp $BI '{"action":"PREPARE"}')" 409
chk "proof 201" "$(code -XPOST $BASE/api/v1/orders/$BC/payment-proof -F token=$BT -F provider=BANKAK -F txRef=SH$RUN -F senderName="محمد" -F receipt=@$T/rc.png)" 201
PB=$(sql "select p.id from payment_transactions p where p.order_id='$BI'")
chk "approve 200" "$(code -b $ver -XPATCH $BASE/api/v1/admin/payments/$PB/verify -H "$JH" -d '{"decision":"APPROVE"}')" 200
chk "PAID_CONFIRMED" "$(st $BC)" PAID_CONFIRMED
chk "PREPARE 200" "$(tr $disp $BI '{"action":"PREPARE"}')" 200
chk "local dispatch on Zone B order 400" "$(local_ship $disp $BI)" 400
chk "waybill required 400" "$(inter_ship $disp $BI)" 400
chk "bad image 415" "$(inter_ship $disp $BI $T/fake.png)" 415
chk "still PREPARING after rejects" "$(st $BC)" PREPARING
chk "intercity dispatch 201" "$(inter_ship $disp $BI $T/wb.png)" 201
chk "SHIPPED_INTERCITY" "$(st $BC)" SHIPPED_INTERCITY
chk "stock committed (prepaid)" "$(stock)" 16/0
TR=$(j "$BASE/api/v1/orders/track/$BC?token=$BT")
chk "track shows waybill number" "$(echo $TR | jq -r '.shipments[0].waybillNumber')" W$RUN
chk "track shows phone" "$(echo $TR | jq -r '.shipments[0].driverOrOfficePhone')" 0922222222
WU=$(echo $TR | jq -r '.shipments[0].waybillImageUrl')
chk "track waybill image served" "$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$BASE$WU")" "200 image/png"
chk "prepaid cancel 409" "$(tr $disp $BI '{"action":"CANCEL","reason":"اختبار"}')" 409
chk "DELIVER without COD collection ok 200" "$(tr $disp $BI '{"action":"DELIVER"}')" 200
chk "prepaid payment stays VERIFIED" "$(sql "select string_agg(status::text,',') from payment_transactions where order_id='$BI'")" VERIFIED

# ---- cancel COD before shipping
C=$(mk $ATB COD); CC=$(echo $C | jq -r .trackingCode); CI=$(oid $CC)
chk "reserved 2" "$(stock)" 16/2
chk "cancel needs reason 400" "$(tr $disp $CI '{"action":"CANCEL"}')" 400
chk "cancel 200" "$(tr $disp $CI '{"action":"CANCEL","reason":"العميل غير رأيه"}')" 200
chk "CANCELLED" "$(st $CC)" CANCELLED
chk "reservation released" "$(stock)" 16/0
chk "cancelled cannot be prepared 409" "$(tr $disp $CI '{"action":"PREPARE"}')" 409

# ---- delivery failed then redispatch (no double commit)
D=$(mk $ATB COD); DC=$(echo $D | jq -r .trackingCode); DI=$(oid $DC)
tr $disp $DI '{"action":"PREPARE"}' >/dev/null; local_ship $disp $DI >/dev/null
chk "committed once" "$(stock)" 14/0
chk "DELIVERY_FAILED 200" "$(tr $disp $DI '{"action":"DELIVERY_FAILED","reason":"لم يرد"}')" 200
chk "status DELIVERY_FAILED" "$(st $DC)" DELIVERY_FAILED
chk "redispatch 201" "$(local_ship $disp $DI)" 201
chk "no double commit" "$(stock)" 14/0
chk "back OUT_FOR_LOCAL_DELIVERY" "$(st $DC)" OUT_FOR_LOCAL_DELIVERY
# ---- delivery failed then cancel restocks
tr $disp $DI '{"action":"DELIVERY_FAILED"}' >/dev/null
chk "cancel after failure 200" "$(tr $disp $DI '{"action":"CANCEL","reason":"العميل رفض"}')" 200
chk "restocked" "$(stock)" 16/0

# ---- concurrent DELIVER
E=$(mk $ATB COD); EC=$(echo $E | jq -r .trackingCode); EI=$(oid $EC)
tr $disp $EI '{"action":"PREPARE"}' >/dev/null; local_ship $disp $EI >/dev/null
( tr $disp $EI '{"action":"DELIVER"}' > $T/c1 ) & ( tr $own $EI '{"action":"DELIVER"}' > $T/c2 ) & wait
chk "concurrent DELIVER: exactly one 200" "$(cat $T/c1 $T/c2 | grep -o 200 | wc -l)" 1
chk "concurrent DELIVER: one 409" "$(cat $T/c1 $T/c2 | grep -o 409 | wc -l)" 1
chk "one COD payment row" "$(sql "select count(*) from payment_transactions where order_id='$EI'")" 1
chk "final stock" "$(stock)" 14/0
[ $fail = 0 ] && echo "ALL OK" || { echo "SOME FAILED"; exit 1; }
