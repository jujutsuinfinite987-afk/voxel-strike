# Créditos e licença — morteiro Superb Warfare

O modelo Bedrock do morteiro, sua textura, animação de carregamento/disparo, modelo e textura do projétil e os sons associados foram portados do arquivo Superb Warfare 0.8.9.2 hotfix para Minecraft 1.21.1 fornecido pelo usuário.

Recursos de origem (dentro do JAR):
- `assets/superbwarfare/models/bedrock/vehicle/mortar.geo.json`
- `assets/superbwarfare/textures/bedrock/vehicle/mortar.png`
- `assets/superbwarfare/animations/bedrock/vehicle/mortar.animation.json`
- `assets/superbwarfare/models/bedrock/projectile/mortar_shell.geo.json`
- `assets/superbwarfare/textures/bedrock/projectile/mortar_shell.png`
- `assets/superbwarfare/sounds/mortar_fire.ogg`, `mortar_load.ogg` e `mortar_distant.ogg`

O mod Superb Warfare declara licença GPL-3.0. A cópia dessa licença está em `LICENSE-GPL-3.0`. Este port conserva a atribuição ao projeto original e adapta o formato Bedrock/Java para Three.js no Voxel Strike.

O comportamento foi adaptado a partir da definição do veículo `assets/superbwarfare/sbw/vehicles/mortar.json` e das classes `MortarEntity` e `MortarRenderer`: uma munição carregada por vez, ângulo de elevação de 20° a 89°, animação de 1,5 s, lançamento após a inserção da munição, raio de explosão 8 e dano explosivo 100.
