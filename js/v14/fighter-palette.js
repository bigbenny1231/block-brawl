import { PALETTES, hasSignatureDye } from '../characters.js';
import { paletteMap } from './hero-sculpt.js';

export function fighterPalette(character, skin) {
  const dye = PALETTES[skin]?.fn ? paletteMap(skin, character.id) : null;
  return {
    dye,
    strength: skin === 'neon' ? .73 : .97,
    signature: hasSignatureDye(character.id, skin),
    greenPipper: character.id === 'pipper' && skin === 'greenbro',
    protectSkin: character.id !== 'gammoth' && character.id !== 'venomaw' && character.id !== 'brimshell',
  };
}

// Both the painted head and skinned body sample this transform in linear space.
// The signature Gilded Bolt dye targets blue fur. Eyes, gloves and muzzle stay
// readable because they do not use the blue channel as their dominant pigment.
export function addFighterPalette(shader, palette) {
  if (!palette.dye) return;
  shader.uniforms.fighterPalette = { value: palette.dye };
  shader.uniforms.dyeStrength = { value: palette.strength };
  shader.fragmentShader = `
    uniform highp sampler3D fighterPalette;
    uniform float dyeStrength;

    vec3 shadeFighterPalette(vec3 color, float mask) {
      float high = max(max(color.r, color.g), color.b);
      float low = min(min(color.r, color.g), color.b);
      float chroma = high - low;
      vec3 dyed = texture(fighterPalette,(clamp(color,0.,1.)*15.+.5)/16.).rgb;
      ${palette.signature ? 'return mix(color, dyed, mask);' : `
        float neutral = smoothstep(.018,.095,chroma + high*.055);
        return mix(color,dyed,neutral * mask * dyeStrength);
      `}
    }
  ` + shader.fragmentShader;
}
