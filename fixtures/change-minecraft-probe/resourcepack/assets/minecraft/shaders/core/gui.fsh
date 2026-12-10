#version 330

// MSM's own fragment shader for the B1223 probe: every GUI fill drawn blue.
layout(location = 0) out vec4 fragColor;

void main() {
    fragColor = vec4(0.0, 0.0, 1.0, 1.0);
}
