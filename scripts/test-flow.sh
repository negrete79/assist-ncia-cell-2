#!/bin/bash
# Teste end-to-end da camada comercial NEGRET'S
set -e
B=http://localhost:3000
J=/tmp/negrets-test
mkdir -p $J

echo "=== 1. login admin (senha padrão) ==="
curl -s -c $J/cookies.txt -X POST $B/api/admin/login -H 'Content-Type: application/json' -d '{"password":"Negrets@2026"}'
echo ""

echo "=== 2. sessão válida? ==="
curl -s -b $J/cookies.txt $B/api/admin/login
echo ""

echo "=== 3. login com senha ERRADA (deve falhar) ==="
curl -s -X POST $B/api/admin/login -H 'Content-Type: application/json' -d '{"password":"errada"}'
echo ""

echo "=== 4. stats (dashboard) ==="
curl -s -b $J/cookies.txt $B/api/admin/stats | head -c 400
echo ""

echo "=== 5. lojas listadas ==="
curl -s -b $J/cookies.txt "$B/api/admin/stores?q=joao" | python3 -c 'import json,sys; d=json.load(sys.stdin); print([(s["name"],s["mode"],s["daysLeft"]) for s in d["stores"]])'

echo "=== 6. antiguir trial de TESTDEVICE001 (simula vencimento) ==="
python3 -c "
import sqlite3
c = sqlite3.connect('db/custom.db')
import datetime
past = (datetime.datetime.utcnow() - datetime.timedelta(days=1)).strftime('%Y-%m-%d %H:%M:%S')
c.execute(\"UPDATE Store SET trialEnd=? WHERE deviceId='TESTDEVICE001'\", (past,))
c.commit()
for r in c.execute('SELECT deviceId, trialEnd, status FROM Store'):
    print(r)
c.close()
"
echo ""

echo "=== 7. sync após vencimento → deve vir locked/trial_over ==="
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"TESTDEVICE001"}' | python3 -m json.tool | head -8

echo "=== 8. gerar Pix (modo demo) ==="
PAY=$(curl -s -X POST $B/api/lic/pay -H 'Content-Type: application/json' -d '{"did":"TESTDEVICE001"}')
echo "$PAY" | python3 -c 'import json,sys; d=json.load(sys.stdin); print("payId:",d.get("payId")); print("amount:",d.get("amount")); print("demo:",d.get("demo")); print("qr len:",len(d.get("qrBase64") or "")); print("copia:",(d.get("copiaCola") or "")[:80])'
PAYID=$(echo "$PAY" | python3 -c 'import json,sys; print(json.load(sys.stdin)["payId"])')

echo "=== 9. status do pagamento (pendente) ==="
curl -s "$B/api/lic/pay?id=$PAYID&did=TESTDEVICE001"
echo ""

echo "=== 10. simular pagamento pelo admin ==="
curl -s -b $J/cookies.txt -X POST $B/api/admin/payments/$PAYID -H 'Content-Type: application/json' -d '{"action":"simulate"}'
echo ""

echo "=== 11. status após aprovação → approved ==="
curl -s "$B/api/lic/pay?id=$PAYID&did=TESTDEVICE001" | python3 -c 'import json,sys; d=json.load(sys.stdin); print("status:",d["status"]); print("state:",d["state"])'

echo "=== 12. sync → deve vir licensed ==="
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"TESTDEVICE001"}' | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["state"])'
