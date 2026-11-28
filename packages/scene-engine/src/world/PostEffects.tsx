import { Bloom, DepthOfField, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { Vector3 } from 'three';
/** Only mounted on high. All SMAA lookup data is bundled in postprocessing. */
export function PostEffects({ focus }: { focus?: Vector3 | undefined }) {
  return <EffectComposer multisampling={0} enableNormalPass>
    <N8AO aoRadius={0.65} intensity={1.1} distanceFalloff={1.4} quality="high" color="#655a51" />
    <Bloom luminanceThreshold={1.1} luminanceSmoothing={0.4} intensity={0.35} mipmapBlur />
    {focus ? <DepthOfField target={focus} worldFocusRange={12} bokehScale={0.65} height={480} /> : <></>}
    {/* ACES keeps colours punchy; AgX washed the sky out to grey. */}
    <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    <HueSaturation saturation={0.12} />
    <Vignette eskil={false} offset={0.22} darkness={0.22} />
    <SMAA />
  </EffectComposer>;
}
