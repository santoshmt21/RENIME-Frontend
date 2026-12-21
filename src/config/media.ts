const CLOUDINARY_BASE =
  'https://res.cloudinary.com/dg2zafpm4';

const IMAGE_OPTIONS = 'f_auto,q_auto,w_1920,c_limit';
const VIDEO_OPTIONS = 'f_mp4,q_auto,w_1280,c_limit,vc_h264';

export const SPOTLIGHT_IMAGES: Record<string, string> = {
  'death-note.jpg':
    `${CLOUDINARY_BASE}/image/upload/${IMAGE_OPTIONS}/v1797832588/death-note_nw9yjn.jpg`,

  'silent-voice.jpg':
    `${CLOUDINARY_BASE}/image/upload/${IMAGE_OPTIONS}/v1797832589/silent-voice_srhejg.jpg`,

  'hajime-no-ippo.jpg':
    `${CLOUDINARY_BASE}/image/upload/${IMAGE_OPTIONS}/v1797832587/hajime-no-ippo_mhpxst.jpg`,

  'jujutsu-kaisen-0.jpg':
    `${CLOUDINARY_BASE}/image/upload/${IMAGE_OPTIONS}/v1797832589/jujutsu-kaisen-0_xggwho.jpg`,

  'vagabond.jpg':
    `${CLOUDINARY_BASE}/image/upload/${IMAGE_OPTIONS}/v1797832591/vagabond_liyadf.jpg`,

  'spider-verse.jpg':
    `${CLOUDINARY_BASE}/image/upload/${IMAGE_OPTIONS}/v1797832588/spider-verse_jp6aae.jpg`,

  'one-piece.jpg':
    `${CLOUDINARY_BASE}/image/upload/${IMAGE_OPTIONS}/v1797832589/one-piece_p1ughm.jpg`,
};

export const INTRO_VIDEO =
  `${CLOUDINARY_BASE}/video/upload/${VIDEO_OPTIONS}/v1797832622/renime-intro_qgp2oo.mp4`;

export const LOCAL_INTRO_VIDEO =
  `${import.meta.env.BASE_URL}videos/renime-intro.mp4`;

export function getLocalSpotlightImage(filename: string) {
  return `${import.meta.env.BASE_URL}hero/${filename}`;
}

export function getSpotlightImage(filename: string) {
  return SPOTLIGHT_IMAGES[filename] ||
    getLocalSpotlightImage(filename);
}
