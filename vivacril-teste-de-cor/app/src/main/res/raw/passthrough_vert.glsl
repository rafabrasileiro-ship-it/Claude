#version 300 es
// Quad de tela cheia. vScreenUV: (0,0) = canto superior esquerdo da tela, y para baixo.
layout(location = 0) in vec2 aPos;
out vec2 vScreenUV;
void main() {
    vScreenUV = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
}
