# Formato `.r3d` (malhas) e `.r3dMap` (mapas) do Motor Rock

Engenharia reversa para estudo pessoal. Validada nos 330 arquivos `.r3d` do jogo (0 falhas) e em 66 mapas.

## `.r3d`: malha 3D, little-endian

| Offset | Tipo | Conteúdo |
|---|---|---|
| 0 | 4 bytes | zeros (versão ou reservado) |
| 4 | 2 bytes | `00 01`, provável identificador do formato de vértice |
| 6 | u32 | `N` = número de vértices |
| 10 | N × 32 bytes | vértices: `x y z  nx ny nz  u v` (8 × float32) |
| 10 + 32N | u32 | `T` = número de triângulos |
| +4 | T × 3 × u32 | índices dos triângulos |
| depois | `4 + 12·k` bytes | cauda, provavelmente `k` grupos de submalha ou material (3 × u32 cada); não decodificada |

- A cauda tem 16, 28, 40, 52, 64 ou 76 bytes na maioria dos arquivos (`k` = 1 a 6).
- Os índices são u32 mesmo em malhas pequenas.
- A orientação parece **Z para cima** (os mapas usam Z como altura).
- Os arquivos `px*.r3d` (por exemplo `pxTrack1.r3d`) são malhas de colisão do PhysX, mais simples que as visuais.
- `*Convex.r3d` são cascos convexos de colisão dos carros.
- `*Crush.r3d` são a versão amassada do carro, com a mesma estrutura.
- As texturas são `.dds` (DXT) com o mesmo nome base, por exemplo `Car/marauder.dds`.
- O mapeamento malha → textura está nos XMLs (`garage.xml`, `db.xml`), em tags como `<mesh item="Car\marauder.r3d">` e `<texture item="...">`.

Leitor completo: `tools/r3d.py` (`load()` devolve vértices, índices e a cauda; `obj()` exporta OBJ).

## `.r3dMap`: mapa, XML puro

```
<root><map>
  <ctEffects/> <ctDecoration/> <ctTrack/> <ctWeapon/> <ctCar/> <ctWaypoint/> <ctBonus/>
  <trace/> <sunPos/> <sunRot/>
</map></root>
```

- Cada item de `ct*` é `<nomeN><record lib="...">world\db\root\ct...\<Mundo>\<id></record><pos>x y z</pos><scale>sx sy sz</scale><rot>qx qy qz qw</rot></nomeN>`.
- O `record` aponta para uma entrada de `db.xml`, que define malha, física, comportamentos, sons e efeitos.
- A pista é montada com **peças modulares** em `ctTrack` (reta, curva, cruzamento, T, rampa, ponte, salto), cerca de 17 a 96 por mapa.
- `ctDecoration` (árvores, postes, semáforos) tem de 15 a 446 itens por mapa.
- `ctBonus` traz dinheiro, kit médico, munição, escudo, mina de espinhos, seta de velocidade, óleo e poças de terreno.
- `ctWaypoint` está vazio nos mapas, então o caminho da IA deve estar em `<trace>` ou ser calculado em tempo de execução. Isso não foi verificado.
- Rotação é quaternion `(x, y, z, w)` e escala é por eixo.

Reconstrução completa: `tools/maps.py`, com resultados em `renders/maps_world*.png`.

## Outros dados legíveis
- `db.xml` (1 MB): biblioteca de objetos (97 efeitos, 8 decorações, 6 pistas, 25 armas, 17 carros, 13 bônus), com física PhysX (densidade, atrito, grupos) e comportamentos.
- `garage.xml`, `workshop.xml`, `tournamet.xml`, `achievment.xml`: carros, loja, torneio e desbloqueios.
- `Data/english.txt` e as outras línguas: UTF-16 LE, no formato `chave "texto"`.
- `Data/Shaders/*.fx`: HLSL em texto.
- `Data/Car/*Wheel.txt`: parâmetros das rodas por carro.
- `Data/Music` e `Data/Sounds`: `.ogg`.
- `Data/Video`: AVI H.264.
