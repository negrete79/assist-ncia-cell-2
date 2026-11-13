#!/bin/bash
# Teste 2 — anti-reset, chaves, ações manuais, segurança
set -e
B=http://localhost:3000
J=/tmp/negrets-test

echo "=== A. ANTI-RESET: mesmo WhatsApp em novo aparelho (não ganha trial novo) ==="
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"RESETDEVICE999","name":"LOJA TESTE DO JOAO","zap":"31982517147"}' | python3 -c 'import json,sys; d=json.load(sys.stdin); print("state:", d["state"])'

echo "=== B. aparelho sem histórico e sem WhatsApp → trial novo normal ==="
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"FRESHDEVICE01","name":"LOJA NOVA LTDA","zap":"31999998888"}' | python3 -c 'import json,sys; d=json.load(sys.stdin); print("state:", d["state"])'

echo "=== C. gerar 3 chaves de 60 dias ==="
KEYS=$(curl -s -b $J/cookies.txt -X POST $B/api/admin/keys -H 'Content-Type: application/json' -d '{"days":60,"qty":3,"note":"revenda parceiro"}')
echo "$KEYS"
KEY1=$(echo "$KEYS" | python3 -c 'import json,sys; print(json.load(sys.stdin)["keys"][0])')

echo "=== D. resgatar chave no aparelho novo (FRESHDEVICE01) ==="
curl -s -X POST $B/api/lic/redeem -H 'Content-Type: application/json' -d "{\"did\":\"FRESHDEVICE01\",\"key\":\"$KEY1\"}" | python3 -c 'import json,sys; print(json.load(sys.stdin))'

echo "=== E. tentar reutilizar a mesma chave (deve recusar) ==="
curl -s -X POST $B/api/lic/redeem -H 'Content-Type: application/json' -d "{\"did\":\"FRESHDEVICE01\",\"key\":\"$KEY1\"}"
echo ""

echo "=== F. chave com formato inválido ==="
curl -s -X POST $B/api/lic/redeem -H 'Content-Type: application/json' -d '{"did":"FRESHDEVICE01","key":"FOO-123"}'
echo ""

echo "=== G. ativação manual 1 ano na LOJA TESTE ==="
STOREID=$(curl -s -b $J/cookies.txt "$B/api/admin/stores?q=joao" | python3 -c 'import json,sys; print(json.load(sys.stdin)["stores"][0]["id"])')
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STOREID -H 'Content-Type: application/json' -d '{"action":"activate","days":365,"note":"pagou no balcão"}'
echo ""

echo "=== H. ativar 60 dias na loja nova (soma por cima da chave de 60d) ==="
STORE2=$(curl -s -b $J/cookies.txt "$B/api/admin/stores?q=FRESHDEVICE01" | python3 -c 'import json,sys; print(json.load(sys.stdin)["stores"][0]["id"])')
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"activate","days":60}'
echo ""

echo "=== I. vitalício ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"activate","days":null}'
echo ""

echo "=== J. editar loja (troca de nome + device) ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"edit","name":"LOJA NOVA RENOMEADA","deviceId":"FRESHDEVICE01"}'
echo ""

echo "=== K. bloquear → sync locked/blocked → desbloquear ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"block"}'
echo ""
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"FRESHDEVICE01"}' | python3 -c 'import json,sys; print("apos bloqueio:", json.load(sys.stdin)["state"])'
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"unblock"}'
echo ""
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"FRESHDEVICE01"}' | python3 -c 'import json,sys; print("apos desbloqueio:", json.load(sys.stdin)["state"])'

echo "=== L. excluir loja com senha ERRADA (deve recusar) ==="
curl -s -b $J/cookies.txt -X DELETE $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"adminPass":"errada"}'
echo ""

echo "=== M. sem cookie de sessão → 401 ==="
curl -s $B/api/admin/stores
echo ""

echo "=== N. alterar preço para 157.90 e ler ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/settings -H 'Content-Type: application/json' -d '{"price":157.90,"trialDays":15}'
echo ""
curl -s $B/api/lic/pubinfo
echo ""

echo "=== O. restaurar preço/trial ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/settings -H 'Content-Type: application/json' -d '{"price":147,"trialDays":30}' > /dev/null
echo "restaurado"

echo "=== P. trocar token inválido (deve recusar) ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/settings -H 'Content-Type: application/json' -d '{"mpToken":"TOKEN-FALSO-123"}'
echo ""

echo "=== Q. webhook MP sem token/config → responde ok ==="
curl -s -X POST $B/api/webhooks/mercadopago -H 'Content-Type: application/json' -d '{"type":"payment","data":{"id":"123456"}}'
echo ""

echo "=== R. CSV de lojas (primeiras linhas) ==="
curl -s -b $J/cookies.txt "$B/api/admin/export?type=stores" | head -4

echo "=== S. CSV de pagamentos (primeiras linhas) ==="
curl -s -b $J/cookies.txt "$B/api/admin/export?type=payments" | head -3

echo "=== T. stats final ==="
curl -s -b $J/cookies.txt $B/api/admin/stats | python3 -c 'import json,sys; print(json.load(sys.stdin)["totals"])'
