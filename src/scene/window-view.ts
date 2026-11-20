import type { MeshStandardMaterial, Texture, Vector3 } from 'three'

/** The red and green channels trace two rooflines in the GLB's original city artwork. */
export function bindWindowView(
  material: MeshStandardMaterial,
  rooflines: Texture,
  solarVector: { value: Vector3 },
  daySky: { value: number },
  nightSky: { value: number },
  cloudTime: { value: number },
) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      rooflines: { value: rooflines },
      solarVector,
      daySky,
      nightSky,
      cloudTime,
    })
    // Orthographic rays are parallel. The view matrix gives the heading for the whole pane.
    shader.vertexShader = `varying vec2 windowAngle;
${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       windowAngle = vec2(atan(viewMatrix[2].z, viewMatrix[0].z) - 0.828,
                          asin(clamp(viewMatrix[1].z, -1.0, 1.0)) - 0.366);`,
    )
    shader.fragmentShader = `
      varying vec2 windowAngle;
      uniform sampler2D rooflines;
      uniform vec3 solarVector;
      uniform float daySky, nightSky, cloudTime;

      vec3 buildingColor(sampler2D artwork, vec2 uv) {
        vec3 city = texture2D(artwork, uv).rgb;
        float value = dot(city, vec3(.28, .57, .15));
        vec3 day = vec3(.068, .11, .17) + sqrt(value) * vec3(.54, .65, .76);
        vec3 night = vec3(.009, .015, .034) + sqrt(value) * vec3(.07, .11, .20);
        float lamps = smoothstep(.18, .58, city.g) * smoothstep(.15, .38, city.r - city.b);
        float glow = .87 + .13 * sin(cloudTime * .19 + dot(floor(uv * 80.), vec2(9.2, 4.7)));
        night = mix(night, vec3(1.0, .52, .15) * glow, lamps);
        return mix(mix(city, day, daySky), night, nightSky);
      }

      ${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `
      vec2 pane = vEmissiveMapUv - vec2(.5, .56);
      vec2 skyUv = pane * vec2(.64, .86) + vec2(.5, .56) + windowAngle * vec2(.30, .33);
      vec2 farUv = pane * vec2(.67, .73) + vec2(.50, .56) + windowAngle * vec2(.18, .19);
      vec2 nearUv = pane * vec2(.51, .74) + vec2(.61, .69) + windowAngle * vec2(.065, .075);

      // Use the cloud-only upper part of the panorama, fading into haze at the horizon.
      float cloudX = 1. - abs(mod(skyUv.x + cloudTime * .007, 2.) - 1.);
      float cloudY = clamp(.09 + skyUv.y * .60, 0., .42);
      vec3 clouds = texture2D(emissiveMap, vec2(cloudX, cloudY)).rgb;
      float haze = smoothstep(.38, .64, skyUv.y);
      float crest = smoothstep(.12, .78, clouds.r);
      vec3 sunset = mix(clouds, vec3(1.32, .46, .085), haze);
      vec3 blue = mix(vec3(.15, .43, .75), vec3(.84, .94, 1.05), crest * .82);
      blue = mix(blue, vec3(.76, .87, .96), haze);
      vec3 night = mix(vec3(.008, .017, .055), vec3(.052, .077, .14), crest);
      night = mix(night, vec3(.1, .12, .21), haze);
      vec3 sky = mix(mix(sunset, blue, daySky), night, nightSky);

      vec2 sunUv = vec2(.5 - atan(solarVector.z, -solarVector.x) / 1.85,
                        .62 - asin(clamp(solarVector.y, -1., 1.)) / 1.22);
      float sun = 1. - smoothstep(.017, .022, length((skyUv - sunUv) * vec2(1.3, 1.)));
      sky += vec3(1.8, 1.14, .45) * sun * smoothstep(0., .06, solarVector.y) * step(solarVector.x, 0.);
      float moon = 1. - smoothstep(.016, .019, length((skyUv - vec2(.60, .43)) * vec2(1.3, 1.)));
      sky += vec3(.64, .77, .96) * moon * nightSky * (1. - .42 * crest);

      vec3 landscape = mix(sky, buildingColor(emissiveMap, farUv), texture2D(rooflines, farUv).r);
      totalEmissiveRadiance *= mix(landscape, buildingColor(emissiveMap, nearUv), texture2D(rooflines, nearUv).g);
      `,
    )
  }
}
