import type { AuthorPicturesOptions } from '#vscode/tools/author-pictures';
import { OTHER_IMAGES, SAMPLE_IMAGE, SAMPLE_PICTURE } from './pictures';

const IMAGES: Readonly<Record<string, string>> = {
  ...OTHER_IMAGES,
  [SAMPLE_PICTURE]: SAMPLE_IMAGE,
};

/** Answers in the place of the servers of pictures, since no scene may reach a real one. */
export const sendPicture: AuthorPicturesOptions['request'] = async ({
  url,
}) => {
  const found = IMAGES[`${url.origin}${url.pathname}`];
  const [, image = ''] = found?.split('base64,') ?? [];
  return {
    status: found === undefined ? 404 : 200,
    headers: {},
    body: Buffer.from(image, 'base64'),
  };
};
