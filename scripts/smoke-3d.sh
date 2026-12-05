#!/usr/bin/env bash
# Phase 3 step 1 smoke: 3D asset upload/serve API. Needs app (cwd apps/web for STORAGE_DIR), seeded DB, node, jq, psql.
BASE=${BASE:-http://localhost:3100}; PW=${PW:-ChangeMe!12345}; PGURL=${PGURL:-postgresql://store:store@localhost:5432/sudan_store}; fail=0
chk() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got $2, want $3)"; fail=1; fi; }
j() { curl -s "$@"; }; code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
sql() { psql "$PGURL" -Atc "$1"; }; JH='content-type: application/json'
login() { curl -s -o /dev/null -c "$1" -XPOST "$BASE/api/v1/auth/login" -H "$JH" -d "{\"phone\":\"$2\",\"password\":\"$PW\"}"; }
cm=$(mktemp); disp=$(mktemp); login $cm +249900000003; login $disp +249900000002
T=$(mktemp -d); RUN=$RANDOM$RANDOM; SLUG="m3d-$RUN"
node scripts/make-test-glb.mjs $T/a.glb d4a017 >/dev/null; node scripts/make-test-glb.mjs $T/b.glb 3366cc >/dev/null
printf 'RIFF\x1a\x00\x00\x00WEBPVP8L\x0d\x00\x00\x00/\x00\x00\x00\x10\x07\x10\x11\x11\x88\x88\xfe\x07\x00' > $T/p.webp
echo "just text" > $T/fake.glb; head -c 3000000 /dev/zero > $T/big.glb
python3 - $T <<'PY'
import struct,json,sys
t=sys.argv[1]
def glb(js):
    j=json.dumps(js).encode(); j+=b' '*((4-len(j)%4)%4); tot=20+len(j)
    return struct.pack('<IIIII',0x46546c67,2,tot,len(j),0x4e4f534a)+j
open(t+'/ext.glb','wb').write(glb({"asset":{"version":"2.0"},"meshes":[{}],"buffers":[{"uri":"https://evil.example/x.bin","byteLength":4}]}))
PY
head -c 400000 /dev/urandom > $T/bigposter.webp
PID=$(j -b $cm -XPOST $BASE/api/v1/admin/products -H "$JH" -d "{\"slug\":\"$SLUG\",\"categorySlug\":\"men-tshirts\",\"titleAr\":\"نموذج\",\"productType\":\"APPAREL\",\"basePriceSdg\":1000}" | jq -r .id)
up() { curl -s -w ' %{http_code}' -b $1 -XPOST $BASE/api/v1/admin/products/$PID/assets-3d "${@:2}"; }
sc() { awk '{print $NF}'; }
chk "upload anonymous 401" "$(code -XPOST $BASE/api/v1/admin/products/$PID/assets-3d -F glb=@$T/a.glb)" 401
chk "upload dispatcher 403" "$(up $disp -F glb=@$T/a.glb | sc)" 403
chk "no file 400" "$(up $cm -F isPrimary=true | sc)" 400
chk "text file as glb 415" "$(up $cm -F glb=@$T/fake.glb | sc)" 415
chk "3 MB glb 413" "$(up $cm -F glb=@$T/big.glb | sc)" 413
chk "glb with remote reference 415" "$(up $cm -F glb=@$T/ext.glb | sc)" 415
chk "poster over 300 KB 413" "$(up $cm -F glb=@$T/a.glb -F poster=@$T/bigposter.webp | sc)" 413
chk "poster not an image 415" "$(up $cm -F glb=@$T/a.glb -F poster=@$T/fake.glb | sc)" 415
chk "bad camera 400" "$(up $cm -F glb=@$T/a.glb -F 'cameraDefaults={"fov":500}' | sc)" 400
chk "unknown product 404" "$(code -b $cm -XPOST $BASE/api/v1/admin/products/00000000-0000-0000-0000-000000000000/assets-3d -F glb=@$T/a.glb)" 404
chk "nothing stored by rejected uploads" "$(sql "select count(*) from product_3d_assets where product_id='$PID'")" 0
R1=$(up $cm -F glb=@$T/a.glb -F poster=@$T/p.webp -F 'cameraDefaults={"position":[0,1,5],"fov":35}')
chk "valid upload 201" "$(echo "$R1" | sc)" 201
J1=$(echo "$R1" | sed 's/ [0-9]*$//'); A1=$(echo $J1 | jq -r .id)
chk "first asset is primary" "$(echo $J1 | jq -r .isPrimary)" true
chk "uncompressed model warns" "$(echo $J1 | jq -r '.warning|startswith("model is not")')" true
chk "size recorded in KB" "$(echo $J1 | jq -r .sizeKb)" 2
R2=$(up $cm -F glb=@$T/b.glb); A2=$(echo "$R2" | sed 's/ [0-9]*$//' | jq -r .id)
chk "second asset not primary" "$(sql "select is_primary from product_3d_assets where id='$A2'")" f
chk "isPrimary=true moves primary" "$(up $cm -F glb=@$T/b.glb -F isPrimary=true | sed 's/ [0-9]*$//' | jq -r .isPrimary) $(sql "select count(*) from product_3d_assets where product_id='$PID' and is_primary")" "true 1"
P=$(j $BASE/api/v1/products/$SLUG/3d)
chk "public list: 3 assets, primary first" "$(echo $P | jq -r '[(.assets|length), .assets[0].isPrimary]|join(" ")')" "3 true"
chk "camera defaults round trip" "$(echo $P | jq -c '[.assets[]|select(.id=="'$A1'").camera][0]')" '{"fov":35,"position":[0,1,5]}'
chk "unknown slug 404" "$(code $BASE/api/v1/products/nope-$RUN/3d)" 404
H=$(curl -s -D - -o $T/dl.glb $BASE/api/v1/assets/3d/$A1.glb)
chk "glb served 200" "$(echo "$H" | head -1 | awk '{print $2}')" 200
chk "glb content type" "$(echo "$H" | grep -i '^content-type' | tr -d '\r' | awk '{print $2}')" model/gltf-binary
chk "glb cache immutable" "$(echo "$H" | grep -ic 'cache-control: public, max-age=31536000, immutable')" 1
chk "served bytes equal upload" "$(cmp -s $T/dl.glb $T/a.glb && echo same)" same
ET=$(echo "$H" | grep -i '^etag' | tr -d '\r' | awk '{print $2}')
chk "etag revalidation 304" "$(code -H "if-none-match: $ET" $BASE/api/v1/assets/3d/$A1.glb)" 304
chk "poster served as webp" "$(curl -s -o /dev/null -w '%{content_type}' $BASE/api/v1/assets/3d/$A1.webp)" image/webp
chk "non-uuid name 404" "$(code $BASE/api/v1/assets/3d/secret.glb)" 404
chk "traversal 404" "$(code "$BASE/api/v1/assets/3d/..%2F..%2F.env")" 404
RK=$(sql "select receipt_image_key from payment_transactions where receipt_image_key is not null limit 1")
chk "private receipt keys are not reachable here" "$(code "$BASE/api/v1/assets/3d/$(basename ${RK:-x} | sed 's/\.[a-z]*$//').webp")" 404
chk "draco decoder self-hosted (wasm)" "$(curl -s -o /dev/null -w '%{http_code} %{content_type}' $BASE/draco/draco_decoder.wasm)" "200 application/wasm"
chk "PDP renders viewer shell" "$(j $BASE/products/$SLUG | grep -c 'data-testid="viewer"')" 1
chk "delete anonymous 401" "$(code -XDELETE $BASE/api/v1/admin/assets-3d/$A1)" 401
chk "delete dispatcher 403" "$(code -b $disp -XDELETE $BASE/api/v1/admin/assets-3d/$A1)" 403
PRIM=$(sql "select id from product_3d_assets where product_id='$PID' and is_primary")
chk "delete primary 200" "$(code -b $cm -XDELETE $BASE/api/v1/admin/assets-3d/$PRIM)" 200
chk "another asset became primary" "$(sql "select count(*) from product_3d_assets where product_id='$PID' and is_primary")" 1
chk "delete again 404" "$(code -b $cm -XDELETE $BASE/api/v1/admin/assets-3d/$PRIM)" 404
chk "uploads audited" "$(sql "select count(*) from audit_logs where action='asset3d.create' and entity_id='$PID'")" 3
echo $SLUG > /tmp/last-3d-slug
[ $fail = 0 ] && echo "ALL OK" || { echo "SOME FAILED"; exit 1; }
