from PIL import Image, ImageDraw, ImageFont

W, H = 800, 230
im = Image.new('RGB', (W, H), (12, 10, 6))
d = ImageDraw.Draw(im)
d.rectangle([6, 6, W - 7, H - 7], outline=(212, 175, 55), width=3)
d.rectangle([0, H - 78, W, H], fill=(23, 17, 4))
f1 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 58)
f2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 26)
d.text((W / 2, 82), 'BLACK FRIDAY', font=f1, fill=(212, 175, 55), anchor='mm')
d.text((W / 2, 170), '50% OFF EM ACESSORIOS - SO HOJE', font=f2, fill=(236, 231, 220), anchor='mm')
im.save('/home/z/my-project/download/banner-teste.png')
print('ok', im.size)
