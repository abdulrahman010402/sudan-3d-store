#!/usr/bin/env bash
# Live API smoke test. Usage: BASE=http://localhost:3000 bash scripts/smoke.sh  (needs a seeded DB and jq)
BASE=${BASE:-http://localhost:3000}; PW=${PW:-ChangeMe!12345}; fail=0
chk() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got $2, want $3)"; fail=1; fi; }
j() { curl -s "$@"; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

I15=$(j "$BASE/api/v1/devices/models" | jq '[.brands[].models[]|select(.modelName=="iPhone 15")][0].id')
chk "list+badge: iPhone 15 case compatible" "$(j "$BASE/api/v1/products?category=phone-accessories&phoneModelId=$I15" | jq -r '.items[]|select(.slug=="shockproof-case-iphone-15").compatible')" true
chk "badge: Galaxy case incompatible with iPhone 15" "$(j "$BASE/api/v1/products?category=phone-accessories&phoneModelId=$I15" | jq -r '.items[]|select(.slug=="shockproof-case-galaxy-s24").compatible')" false
chk "badge: earbuds generic (null)" "$(j "$BASE/api/v1/products?category=phone-accessories&phoneModelId=$I15" | jq -r '.items[]|select(.slug=="bluetooth-earbuds").compatible')" null
chk "compatibleOnly hides Galaxy case, keeps generic" "$(j "$BASE/api/v1/products?category=phone-accessories&phoneModelId=$I15&compatibleOnly=true" | jq -r '[.items[].slug]|(index("shockproof-case-galaxy-s24")==null) and (index("bluetooth-earbuds")!=null)')" true
chk "apparel via parent category" "$(j "$BASE/api/v1/products?category=apparel" | jq '.items|length >= 2')" true
chk "unknown category 404" "$(code "$BASE/api/v1/products?category=nope")" 404

V=$(j "$BASE/api/v1/products/shockproof-case-iphone-15" | jq -r '.variants[0].id')
H=$(j "$BASE/api/v1/products/oversized-hoodie-black" | jq -r '.variants[0].id')
P() { j -XPOST "$BASE/api/v1/cart/price" -H 'content-type: application/json' -d "$1"; }
chk "cart: case without model blocked" "$(P "{\"items\":[{\"variantId\":\"$V\",\"qty\":1}]}" | jq -r '.lines[0].error')" PHONE_MODEL_REQUIRED
chk "cart: case with wrong model blocked" "$(P "{\"items\":[{\"variantId\":\"$V\",\"qty\":1,\"phoneModelId\":1}]}" | jq -r '.lines[0].error')" INCOMPATIBLE_PHONE_MODEL
chk "cart: case with iPhone 15 ok" "$(P "{\"items\":[{\"variantId\":\"$V\",\"qty\":2,\"phoneModelId\":$I15}]}" | jq -r '.subtotalSdg')" 18000
chk "cart: server ignores client price" "$(P "{\"items\":[{\"variantId\":\"$H\",\"qty\":1,\"price\":1}]}" | jq -r '.subtotalSdg')" 45000
chk "cart: over-stock rejected" "$(P "{\"items\":[{\"variantId\":\"$H\",\"qty\":20}]}" | jq -r '.lines[0].error')" OUT_OF_STOCK

jar=$(mktemp); jarv=$(mktemp)
chk "admin api anonymous 401" "$(code "$BASE/api/v1/admin/products")" 401
chk "dashboard anonymous redirects" "$(code "$BASE/dashboard/products")" 307
chk "login wrong password 401" "$(code -XPOST "$BASE/api/v1/auth/login" -H 'content-type: application/json' -d '{"phone":"0900000000","password":"wrong"}')" 401
chk "login owner 200" "$(code -c $jar -XPOST "$BASE/api/v1/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"0900000000\",\"password\":\"$PW\"}")" 200
chk "owner /me role" "$(j -b $jar "$BASE/api/v1/auth/me" | jq -r .role)" SUPER_ADMIN
chk "owner admin products 200" "$(code -b $jar "$BASE/api/v1/admin/products")" 200
chk "owner staff page 200" "$(code -b $jar "$BASE/dashboard/staff")" 200
chk "login verifier 200" "$(code -c $jarv -XPOST "$BASE/api/v1/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"+249900000001\",\"password\":\"$PW\"}")" 200
chk "verifier admin products 403" "$(code -b $jarv "$BASE/api/v1/admin/products")" 403
chk "verifier payments page 200" "$(code -b $jarv "$BASE/dashboard/payments")" 200
chk "verifier staff page redirected" "$(code -b $jarv "$BASE/dashboard/staff")" 307
code -b $jarv -XPOST "$BASE/api/v1/auth/logout" >/dev/null
chk "after logout 401" "$(code -b $jarv "$BASE/api/v1/auth/me")" 401
chk "storefront pages 200" "$(code "$BASE/")$(code "$BASE/phone-accessories")$(code "$BASE/products/bluetooth-earbuds")$(code "$BASE/cart")" 200200200200
exit $fail
