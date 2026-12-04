import studioImg from '../../assets/images/video_showreel_hero_1796138077216.jpg';
import cinemaImg from '../../assets/images/cinema_street_scene_1796138077802.jpg';
import productImg from '../../assets/images/product_commercial_still_1796138078581.jpg';
import creatorImg from '../../assets/images/creator_studio_still_1796138080035.jpg';
import type { VideoVisualKey } from '../../data/videoEditingData';

export const VIDEO_VISUAL_ASSETS: Record<VideoVisualKey, string> = {
  studio: studioImg,
  cinema: cinemaImg,
  product: productImg,
  creator: creatorImg,
};
