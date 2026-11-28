import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
/** Texture-free oak grain: subtle plank variation and fine flowing fibres. */
export function WoodFloor({ color }: { color: string }) {
  const material = useMemo(() => {
    const wood = new THREE.MeshStandardMaterial({ color, roughness: 0.66 });
    wood.onBeforeCompile = (shader) => {
      shader.vertexShader = `varying vec3 woodPoint;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nwoodPoint=position;');
      shader.fragmentShader = `varying vec3 woodPoint;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        float plank=floor((woodPoint.x+.5)*12.);
        float grain=sin(woodPoint.z*300.+sin(woodPoint.x*190.)*2.);
        float seam=smoothstep(.0,.035,fract((woodPoint.x+.5)*12.));
        diffuseColor.rgb *= (.92+.035*grain+.065*sin(plank*17.))*mix(.7,1.,seam);`);
    };
    wood.customProgramCacheKey = () => 'palace-oak-v1';
    return wood;
  }, [color]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh position={[0, -0.11, 0]} scale={[11, 0.22, 10]} material={material} receiveShadow><boxGeometry /></mesh>;
}
