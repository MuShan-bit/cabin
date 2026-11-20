import { type MeshStandardMaterial, Vector3 } from 'three'
export function createSurfaceEffects() {
  const solarVector = { value: new Vector3() }
  const sunWash = { value: 1 },
    nightSky = { value: 0 },
    daySky = { value: 0 }
  function gradeSky(material: MeshStandardMaterial) {
    // Keep the source skyline and its lit windows through each time of day.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.solarVector = solarVector
      shader.uniforms.nightSky = nightSky
      shader.uniforms.daySky = daySky
      shader.fragmentShader =
        'uniform vec3 solarVector; uniform float nightSky; uniform float daySky;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
        vec3 city = texture2D(emissiveMap,vEmissiveMapUv).rgb;
        // Remove the painted sun from the sky before placing the live disc.
        vec2 uv=vEmissiveMapUv;
        float originalSun=1.0-smoothstep(.020,.031,length((uv-vec2(.58,.59))*vec2(.91,1.0)));
        vec3 surrounding=.5*(texture2D(emissiveMap,uv+vec2(.038,0.)).rgb+texture2D(emissiveMap,uv-vec2(.038,0.)).rgb);
        city=mix(city,surrounding,originalSun);
        float lightness = dot(city,vec3(.28,.57,.15));
        float windows = smoothstep(.32,.62,city.g) * smoothstep(.15,.38,city.r-city.b) * smoothstep(.57,.71,vEmissiveMapUv.y);
        vec3 midnight = vec3(.006,.012,.038) + sqrt(lightness)*vec3(.035,.092,.19);
        midnight = mix(midnight,vec3(1.0,.55,.15),windows);
        float moon = (1.0-smoothstep(.018,.023,length((vEmissiveMapUv-vec2(.58,.59))*vec2(.91,1.0))));
        midnight = mix(midnight,vec3(.66,.85,1.0),moon);
        vec3 morning = vec3(.055,.11,.18) + sqrt(lightness)*vec3(.56,.77,.84) + .18*city;
        float azimuth=atan(solarVector.z,-solarVector.x);
        vec2 sunUv=vec2(.5-azimuth/1.85,.62-asin(clamp(solarVector.y,-1.,1.))/1.22);
        float disc=1.-smoothstep(.015,.022,length((uv-sunUv)*vec2(.91,1.)));
        float visibleSun=smoothstep(0.,.06,solarVector.y)*step(solarVector.x,0.);
        vec3 sky=mix(city,morning,daySky)+vec3(1.8,1.14,.45)*disc*visibleSun;
        totalEmissiveRadiance *= mix(sky,midnight,nightSky);`,
        )
    }
  }
  // Project the window aperture and blind slats onto nearby fabric and wood.
  // This soft penumbra follows the surfaces at any viewing angle.
  function windowLight(material: MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.solarVector = solarVector
      shader.uniforms.sunWash = sunWash
      shader.vertexShader =
        'varying vec3 roomPosition;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nroomPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        )
      shader.fragmentShader =
        'varying vec3 roomPosition; uniform float sunWash; uniform vec3 solarVector;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float travel = roomPosition.x + 2.78;
        vec2 aperture = roomPosition.zy + travel * solarVector.zy / max(-solarVector.x,.025);
        float widthMask = smoothstep(-1.78,-1.47,aperture.x) * (1.0-smoothstep(.65,1.04,aperture.x));
        float heightMask = smoothstep(.98,1.30,aperture.y) * (1.0-smoothstep(2.55,2.77,aperture.y));
        float mullion = mix(.62, 1.0, smoothstep(.015,.11,abs(aperture.x+.41)));
        float slats = 1.0 - .42 * smoothstep(.42,.93,cos(aperture.y*38.0)) * smoothstep(1.45,2.45,aperture.y);
        outgoingLight += (diffuseColor.rgb * vec3(2.7,.99,.26) + vec3(.034,.011,.004)) * widthMask * heightMask * mullion * slats * sunWash;
        #include <opaque_fragment>`,
        )
    }
  }
  function wallFalloff(material: MeshStandardMaterial, teal: boolean) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 wallPosition;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nwallPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        )
      shader.fragmentShader =
        'varying vec3 wallPosition;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float corner = smoothstep(-2.9,-1.52,${teal ? 'wallPosition.x' : 'wallPosition.z'});
        float height = smoothstep(0.0,3.12,wallPosition.y);
        outgoingLight *= (0.60 + 0.40 * corner) * (0.63 + .37 * height);
        #include <opaque_fragment>`,
        )
    }
    material.customProgramCacheKey = () => (teal ? 'coolWall' : 'warmWall')
  }
  return { solarVector, sunWash, nightSky, daySky, gradeSky, windowLight, wallFalloff }
}
