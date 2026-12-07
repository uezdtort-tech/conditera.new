#!/bin/bash
# Смок ревизии доменов: ИНН-верификация сервером, отмена PM до оплаты, addressJson
set -u
B=http://localhost:3000; D=/tmp/dom-smoke; mkdir -p $D; rm -f $D/*.jar
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
sql() { python3 -I -c "
import sqlite3,sys
r=sqlite3.connect('db/custom.db').execute(sys.argv[1]).fetchone()
print(r[0] if r else '')" "$1"; }
json() { python3 -I -c "import sys,json; d=json.load(sys.stdin); print(d$1)" 2>/dev/null; }

echo "== логины"
echo "anna: $(code -c $D/m.jar -X POST -H 'Content-Type: application/json' -d '{"email":"anna@conditera.ru","password":"conditera123"}' $B/api/auth/login)"
echo "buyer: $(code -c $D/b.jar -X POST -H 'Content-Type: application/json' -d '{"email":"buyer@conditera.ru","password":"buyer12345"}' $B/api/auth/login)"

echo "== 1) ИНН: серверная верификация"
V1=$(curl -s -b $D/m.jar -X PUT -H 'Content-Type: application/json' \
  -d '{"displayName":"Кондитерская «У Ветровой»","city":"Москва","activityType":"SELF_EMPLOYED","inn":"7707083893","legalForm":"ИП"}' \
  $B/api/confectioner/profile)
echo "валидный ИНН → innVerifiedAt: $(echo "$V1" | json "['profile']['innVerifiedAt']" | cut -c1-10)"
C2=$(code -b $D/m.jar -X PUT -H 'Content-Type: application/json' \
  -d '{"displayName":"Кондитерская «У Ветровой»","city":"Москва","activityType":"SELF_EMPLOYED","inn":"7707083894","legalForm":"ИП"}' \
  $B/api/confectioner/profile)
echo "битый ИНН → HTTP $C2 (ожидается 400)"
curl -s -b $D/m.jar -X PUT -H 'Content-Type: application/json' \
  -d '{"displayName":"Кондитерская «У Ветровой»","city":"Москва","activityType":"SELF_EMPLOYED","inn":"7707083893","legalForm":"ИП"}' \
  $B/api/confectioner/profile > /dev/null
echo "восстановлен валидный ИНН"

echo "== 2) PM: отмена до оплаты освобождает позиции"
PM=$(curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' -d '{"title":"Юбилей мамы"}' $B/api/personal-moments | json "['moment']['id']")
PID_POS=$(curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' -d '{"title":"Торт медовый","kind":"CAKE","targetQty":1,"priceKopecks":450000}' "$B/api/personal-moments/$PM/positions" | json "['position']['id']")
echo "moment=$PM position=$PID_POS"
PID=$(sql "SELECT id FROM Product WHERE isActive=1 LIMIT 1")
curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' -d "{\"productId\":\"$PID\",\"qty\":1}" $B/api/cart > /dev/null
KEY="pm-smoke-$(date +%s)"
OID=$(curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' \
  -d "{\"deliveryType\":\"PICKUP\",\"idempotencyKey\":\"$KEY\",\"personalMomentId\":\"$PM\",\"positionIds\":[\"$PID_POS\"],\"addressStructured\":{\"value\":\"Москва, ул. Тверская, д. 10, кв. 5\",\"city\":\"Москва\",\"street\":\"ул. Тверская\",\"house\":\"10\",\"fias\":\"0c1a5b1e-1d54-4a4e-9e2c-9f0e5f4f7f3a\"}}" \
  $B/api/orders | json "['order']['id']")
echo "order=$OID"
echo "addressJson: $(sql "SELECT substr(addressJson,1,60) FROM \"Order\" WHERE id='$OID'")"
LINK0=$(sql "SELECT status FROM PersonalMomentOrderLink WHERE orderId='$OID'")
CAN=$(code -b $D/b.jar -X POST -H 'Content-Type: application/json' -d '{"action":"cancel","reason":"план поменялся"}' "$B/api/orders/$OID/status" 2>/dev/null)
[ "$CAN" = "404" ] && CAN=$(code -b $D/b.jar -X PATCH -H 'Content-Type: application/json' -d '{"action":"cancel","reason":"план поменялся"}' "$B/api/orders/$OID")
LINK1=$(sql "SELECT status FROM PersonalMomentOrderLink WHERE orderId='$OID'")
POS1=$(sql "SELECT isActive FROM PersonalMomentPosition WHERE id='$PID_POS'")
EVT=$(sql "SELECT count(*) FROM PersonalMomentEvent WHERE momentId='$PM' AND type='ORDER_CANCELLED'")
POSACT=$(sql "SELECT count(*) FROM PersonalMomentPosition WHERE momentId='$PM' AND isActive=1")
echo "линк: $LINK0 → $LINK1; позиция isActive=$POS1; событие ORDER_CANCELLED=$EVT; активных позиций=$POSACT"
[ "$LINK1" = "RELEASED" ] && [ "$POS1" = "1" ] && [ "$EVT" = "1" ] && echo "✓ PM освобождение при отмене работает" || echo "✗ PM: проверь значения выше"
echo "повторная отмена → HTTP $(code -b $D/b.jar -X PATCH -H 'Content-Type: application/json' -d '{"action":"cancel"}' "$B/api/orders/$OID") (ожидается 409)"

echo "== 3) addressJson: DELIVERY с валидной структурой / невалидной / PICKUP"
curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' -d "{\"productId\":\"$PID\",\"qty\":1}" $B/api/cart > /dev/null
KEY3="addr-ok-$(date +%s)"
OID3=$(curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' \
  -d "{\"deliveryType\":\"DELIVERY\",\"address\":\"Москва, ул. Тверская, д. 10, кв. 5\",\"addressStructured\":{\"value\":\"Москва, ул. Тверская, д. 10, кв. 5\",\"city\":\"Москва\",\"street\":\"ул. Тверская\",\"house\":\"10\",\"fias\":\"0c1a5b1e-1d54-4a4e-9e2c-9f0e5f4f7f3a\"},\"idempotencyKey\":\"$KEY3\"}" \
  $B/api/orders | json "['order']['id']")
AJ3=$(sql "SELECT coalesce(substr(addressJson,1,40),'NULL') FROM \"Order\" WHERE id='$OID3'")
[ "$AJ3" != "NULL" ] && [ -n "$AJ3" ] && echo "✓ DELIVERY+структура: addressJson=$AJ3" || echo "✗ DELIVERY addressJson=$AJ3 (order=$OID3)"
KEY4="addr-bad-$(date +%s)"
curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' -d "{\"productId\":\"$PID\",\"qty\":1}" $B/api/cart > /dev/null
OID4=$(curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' -d "{\"deliveryType\":\"DELIVERY\",\"address\":\"Москва, Тверская 1\",\"addressStructured\":{\"value\":\"мусор\",\"city\":\"\",\"zip\":\"лишний ключ\"},\"idempotencyKey\":\"$KEY4\"}" $B/api/orders | json "['order']['id']")
AJ4=$(sql "SELECT coalesce(addressJson,'NULL') FROM \"Order\" WHERE id='$OID4'")
AD4=$(sql "SELECT coalesce(substr(address,1,30),'NULL') FROM \"Order\" WHERE id='$OID4'")
[ "$AJ4" = "NULL" ] && [ -n "$AD4" ] && echo "✓ битая структура → только строка: $AD4" || echo "✗ bad: aj=$AJ4 addr=$AD4"
KEY5="addr-pickup-$(date +%s)"
curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' -d "{\"productId\":\"$PID\",\"qty\":1}" $B/api/cart > /dev/null
OID5=$(curl -s -b $D/b.jar -X POST -H 'Content-Type: application/json' -d "{\"deliveryType\":\"PICKUP\",\"idempotencyKey\":\"$KEY5\",\"addressStructured\":{\"value\":\"не пишется\",\"city\":\"Москва\"}}" $B/api/orders | json "['order']['id']")
AJ5=$(sql "SELECT coalesce(addressJson,'NULL') FROM \"Order\" WHERE id='$OID5'")
[ "$AJ5" = "NULL" ] && echo "✓ PICKUP: addressJson не пишется" || echo "✗ PICKUP addressJson=$AJ5"
