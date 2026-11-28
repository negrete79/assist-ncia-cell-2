#!/usr/bin/env python3
"""Monta /tmp/apptest (app + stub do gate) e fixtures de teste (logo + DB seed)."""
import base64, io, json, os, shutil

AP = '/tmp/apptest'
os.makedirs(AP, exist_ok=True)
shutil.copy('/home/z/my-project/work-nf/negrets-v1.9.9.13/site/app.html', f'{AP}/app.html')
open(f'{AP}/lic-gate.js', 'w').write('/* stub de teste — gate desativado */\n')

# logo PNG de teste 120x120 (losango dourado com N)
try:
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (120, 120), (8, 8, 8, 255))
    dr = ImageDraw.Draw(im)
    dr.polygon([(60, 8), (112, 60), (60, 112), (8, 60)], outline=(201, 162, 39, 255), width=6)
    dr.polygon([(60, 30), (90, 60), (60, 90), (30, 60)], outline=(201, 162, 39, 255), width=3)
    buf = io.BytesIO(); im.save(buf, 'PNG')
    logo_url = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
    open(f'{AP}/logo.png', 'wb').write(buf.getvalue())
except Exception as e:
    logo_url = ''
    print('PIL indisponível:', e)

db = {
    "config": {
        "loja": {"nome": "NEGRET'S ASSISTÊNCIA TESTE", "cnpj": "12.345.678/0001-90",
                 "ie": "002.123456.00-12", "im": "123456",
                 "endereco": "Rua do Teste, 123 - Centro", "zap": "31982517147",
                 "cidade": "Belo Horizonte", "rodape": "Obrigado pela confiança!",
                 "linkPref": "https://exemplo.prefeitura.gov.br/nfse",
                 "linkSefaz": "https://exemplo.sefaz.gov.br/nfe",
                 "logo": logo_url},
        "pix": {"chave": "31982517147", "recebedor": "NEGRETS TESTE"},
        "admSenha": "1234", "imei": {"apiUrl": ""},
        "servicos": ["Troca de Tela", "Troca de Bateria", "Limpeza"],
        "equipe": []
    },
    "seq": {},
    "clientes": [{"id": "cli1", "nome": "João da Silva", "tel": "31988887777",
                  "cpf": "123.456.789-00", "end": "Rua A, 1", "criado": 1}],
    "ordens": [{"id": "os1", "num": "OS-0001", "cliId": "cli1", "cliente": "João da Silva",
                "whats": "31988887777", "cpf": "123.456.789-00", "marca": "Samsung",
                "modelo": "A54", "imei": "123456789012345", "imeiSit": "ok",
                "defeito": "Não liga", "acess": "Capa, carregador", "cond": "Riscado",
                "cor": "Preto", "servicos": ["Troca de Tela", "Limpeza"],
                "pecas": [{"nome": "Display A54", "qtd": 1}],
                "check": ["Liga", "Vibra"], "gar": 90, "status": "pronto",
                "data": 1730000000000, "atualizado": 1730000001000,
                "hist": [{"s": "analise", "t": 1730000000000}, {"s": "pronto", "t": 1730000001000}],
                "pags": [], "readyAt": 1730000001000}],
    "notas": [{"id": "nf1", "osId": "os1", "cliId": "cli1", "cliente": "João da Silva",
               "cpfCnpj": "123.456.789-00", "num": "12345", "tipo": "servico",
               "desc": "Reparo em placa de celular Samsung A54", "valor": 350,
               "data": "2026-11-27", "link": "https://exemplo.prefeitura.gov.br/notas/12345.pdf",
               "criado": 1}]
}
open('/tmp/apptest/seed.json', 'w', encoding='utf-8').write(json.dumps(db, ensure_ascii=False))
print('apptest pronto:', os.listdir(AP))
print('logo bytes:', len(logo_url))
