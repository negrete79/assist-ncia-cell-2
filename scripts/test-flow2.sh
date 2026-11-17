#!/bin/bash
# Teste 2 — anti-reset, edição, bloqueio e segurança
# v1.8: as seções de CHAVES e ATIVAÇÃO MANUAL foram REMOVIDAS junto com o
# código (a licença agora vem só do Pix dinâmico aprovado pelo webhook MP).
set -e
B=http://localhost:3000
J=/tmp/negrets-test
mkdir -p $J

PW=$(python3 -c "import re;print(re.search(r\"DEFAULT_ADMIN_PASS = '([^']+)'\",open('src/lib/lic.ts').read()).group(1))")
curl -s -c $J/cookies.txt -X POST $B/api/admin/login -H 'Content-Type: application/json' -d "{\"password\":\"$PW\"}" | python3 -c 'import json,sys; print("login:", json.load(sys.stdin)["ok"])'

echo "=== A. ANTI-RESET: mesmo WhatsApp em novo aparelho (não ganha trial novo) ==="
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"RESETDEVICE999","name":"LOJA TESTE DO JOAO","zap":"31982517147"}' | python3 -c 'import json,sys; d=json.load(sys.stdin); print("state:", d["state"])'

echo "=== B. aparelho sem histórico e sem WhatsApp → trial novo normal ==="
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"FRESHDEVICE01","name":"LOJA NOVA LTDA","zap":"31999998888"}' | python3 -c 'import json,sys; d=json.load(sys.stdin); print("state:", d["state"])'

echo "=== C. gerar chave / resgatar chave / ativar manual → devem estar MORTOS (v1.8) ==="
echo -n "POST /api/admin/keys      → HTTP "
curl -s -o /dev/null -w "%{http_code}\n" -b $J/cookies.txt -X POST $B/api/admin/keys -H 'Content-Type: application/json' -d '{"days":60,"qty":1}'
echo -n "POST /api/lic/redeem      → HTTP "
curl -s -o /dev/null -w "%{http_code}\n" -X POST $B/api/lic/redeem -H 'Content-Type: application/json' -d '{"did":"FRESHDEVICE01","key":"NEG-XXXX-XXXX-XXXX"}'
STORE2=$(curl -s -b $J/cookies.txt "$B/api/admin/stores?q=FRESHDEVICE01" | python3 -c 'import json,sys; print(json.load(sys.stdin)["stores"][0]["id"])')
echo -n "PATCH action=activate     → HTTP "
curl -s -o /dev/null -w "%{http_code}\n" -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"activate","days":365}'

echo "=== D. editar loja (troca de nome) ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"edit","name":"LOJA NOVA RENOMEADA"}'
echo ""

echo "=== E. bloquear → sync locked/blocked → desbloquear ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"block"}'
echo ""
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"FRESHDEVICE01"}' | python3 -c 'import json,sys; print("apos bloqueio:", json.load(sys.stdin)["state"])'
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"action":"unblock"}'
echo ""
curl -s -X POST $B/api/lic/sync -H 'Content-Type: application/json' -d '{"did":"FRESHDEVICE01"}' | python3 -c 'import json,sys; print("apos desbloqueio:", json.load(sys.stdin)["state"])'

echo "=== F. excluir loja com senha ERRADA (deve recusar) ==="
curl -s -b $J/cookies.txt -X DELETE $B/api/admin/stores/$STORE2 -H 'Content-Type: application/json' -d '{"adminPass":"errada"}'
echo ""

echo "=== G. sem cookie de sessão → 401 ==="
curl -s $B/api/admin/stores
echo ""

echo "=== H. alterar preço para 157.90 e ler ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/settings -H 'Content-Type: application/json' -d '{"price":157.90,"trialDays":15}'
echo ""
curl -s $B/api/lic/pubinfo
echo ""

echo "=== I. restaurar preço/trial ==="
curl -s -b $J/cookies.txt -X PATCH $B/api/admin/settings -H 'Content-Type: application/json' -d '{"price":147,"trialDays":30}' > /dev/null
echo "ok"
