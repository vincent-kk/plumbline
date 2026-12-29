import { AUTHOR_PICTURE } from '#vscode/tools/author-pictures/constants/authorPicture';

/**
 * A drawn figure in the place of a picture from GitHub, not a photograph of anybody. It fills its square to the corners as
 * a photograph does, so that a scene shows which shape a view gives it.
 */
export const SAMPLE_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABAAQMAAACQp+OdAAAABlBMVEXAWh776d24pSpAAAAAcUlEQVR42sXPPQrAIAwFYKWDo0fwKD2aHq1H8QiODsVX0oS09EcoFHyL3xCSpzGj47JgXgWxCQB+LZB2TMDyAgfk7+gs1KNa4yimVbX8PaFefqFHPVB4DcCLItBklqctIXEdLuQI+QxPKI8IhNrHP9kAP+p8A4EBL90AAAAASUVORK5CYII=';

/** The address of that picture, and one of which no image comes. Neither is asked for: `sendPicture` answers. */
export const SAMPLE_PICTURE = 'https://avatars.githubusercontent.com/u/1';
export const LOST_PICTURE = 'https://avatars.githubusercontent.com/u/0';

/** The same figure on grounds of other colors, by their addresses, where a scene has people to be told apart. */
export const OTHER_IMAGES = {
  'https://avatars.githubusercontent.com/u/2':
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABAAQMAAACQp+OdAAAABlBMVEUvb4/76d0zijIgAAAAcUlEQVR42sXPPQrAIAwFYKWDo0fwKD2aHq1H8QiODsVX0oS09EcoFHyL3xCSpzGj47JgXgWxCQB+LZB2TMDyAgfk7+gs1KNa4yimVbX8PaFefqFHPVB4DcCLItBklqctIXEdLuQI+QxPKI8IhNrHP9kAP+p8A4EBL90AAAAASUVORK5CYII=',
  'https://avatars.githubusercontent.com/u/3':
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABAAQMAAACQp+OdAAAABlBMVEVPejr76d250psgAAAAcUlEQVR42sXPPQrAIAwFYKWDo0fwKD2aHq1H8QiODsVX0oS09EcoFHyL3xCSpzGj47JgXgWxCQB+LZB2TMDyAgfk7+gs1KNa4yimVbX8PaFefqFHPVB4DcCLItBklqctIXEdLuQI+QxPKI8IhNrHP9kAP+p8A4EBL90AAAAASUVORK5CYII=',
} as const;

/** What the anchor `picture` reads of the figure: a corner that is round enough leaves the ground of the view. */
export const SHOWN_FIGURE =
  AUTHOR_PICTURE.frame.corner > 0.15 ? 'cut corners' : 'whole corners';
/** What it reads of the sample; the color is that of the face. */
export const SHOWN_SAMPLE = `${SHOWN_FIGURE}, #fbe9dd`;
