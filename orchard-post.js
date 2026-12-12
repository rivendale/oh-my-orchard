// Local WebGL passes for Three r187. Keep the scene linear until the final
// screen draw, where Three supplies the renderer's ACES and sRGB transforms.
import * as THREE from './vendor/three/three.module.js';

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Share the tilt-shift blur with bloom. Threshold linear luminance before
// filtering so only near-white glints and HDR highlights feed the halo.
const horizontal = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 stepUV;
  vec4 highlight(float offset) {
    vec3 rgb = texture2D(source, vUv + vec2(offset * stepUV.x, 0.0)).rgb;
    float luminance = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    float energy = smoothstep(0.94, 1.0, luminance);
    return vec4(rgb, energy);
  }
  void main() {
    gl_FragColor = 0.4 * highlight(0.0)
      + 0.24 * (highlight(-1.0) + highlight(1.0))
      + 0.06 * (highlight(-2.0) + highlight(2.0));
  }
`;

const composite = `
  varying vec2 vUv;
  uniform sampler2D source, softImage, depthMap;
  uniform vec2 clipRange, stepUV;

  float distanceAt(vec2 coord) {
    float z = texture2D(depthMap, coord).x;
    return clipRange.x * clipRange.y / mix(clipRange.y, clipRange.x, z);
  }
  // Opposite depth samples cancel a smooth slope. Keep nearby concavities
  // and reject large discontinuities at the sky and foreground silhouettes.
  float occlusion(float center, vec2 axis) {
    float a = center - distanceAt(vUv + axis);
    float b = center - distanceAt(vUv - axis);
    float range = 1.0 - smoothstep(0.32, 0.85, max(abs(a), abs(b)));
    return range * smoothstep(0.01, 0.14, a + b);
  }
  vec4 vertical(float offset) {
    return texture2D(softImage, vUv + vec2(0.0, offset * stepUV.y));
  }
  void main() {
    float d = distanceAt(vUv);
    vec2 r = stepUV * 2.0;
    float ao = occlusion(d, vec2(r.x, 0.0)) + occlusion(d, vec2(0.0, r.y))
      + occlusion(d, r * 0.72) + occlusion(d, vec2(-r.x, r.y) * 0.72);
    vec4 blur = 0.4 * vertical(0.0)
      + 0.24 * (vertical(-1.0) + vertical(1.0))
      + 0.06 * (vertical(-2.0) + vertical(2.0));
    float defocus = smoothstep(0.45, 0.50, abs(vUv.y - 0.50));
    vec3 rgb = mix(texture2D(source, vUv).rgb, blur.rgb, defocus * 0.32);
    rgb *= 1.0 - ao * 0.085;
    rgb += blur.a * vec3(0.12, 0.10, 0.07);
    vec2 p = vUv * 2.0 - 1.0;
    rgb *= vec3(1.055, 1.0, 0.94) * (1.0 - 0.21 * smoothstep(0.36, 2.0, dot(p,p)));
    gl_FragColor = vec4(rgb, 1.0);
    #include <tonemapping_fragment>
    // Deepen shadows without an offset or a change to the white point.
    float value = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor.rgb *= mix(0.74, 1.0, smoothstep(0.0, 0.65, value));
    #include <colorspace_fragment>
  }
`;

export function createPost(renderer, camera) {
  const type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
    type, depthTexture: new THREE.DepthTexture(1, 1),
  });
  const blurTarget = new THREE.WebGLRenderTarget(1, 1, {type, depthBuffer: false});
  const stepUV = new THREE.Vector2();
  const uniforms = {
    source: {value: sceneTarget.texture},
    softImage: {value: blurTarget.texture},
    depthMap: {value: sceneTarget.depthTexture},
    clipRange: {value: new THREE.Vector2(camera.near, camera.far)},
    stepUV: {value: stepUV},
  };
  const pass = fragmentShader => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false,
  });
  const blur = pass(horizontal);
  const finish = pass(composite);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  const screen = new THREE.OrthographicCamera();
  const size = new THREE.Vector2();

  return {
    render(scene) {
      renderer.getDrawingBufferSize(size);
      sceneTarget.setSize(size.x, size.y);
      blurTarget.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      stepUV.set(0.005 * size.y / size.x, 0.005);

      renderer.setRenderTarget(sceneTarget);
      renderer.render(scene, camera);
      renderer.setRenderTarget(blurTarget);
      quad.material = blur;
      renderer.render(quad, screen);
      renderer.setRenderTarget(null);
      quad.material = finish;
      renderer.render(quad, screen);
    },
    dispose() {
      sceneTarget.dispose();
      blurTarget.dispose();
      quad.geometry.dispose();
      blur.dispose();
      finish.dispose();
    },
  };
}
