/** The id of the view, as the manifest contributes it. */
export const REVIEWER_VIEW = 'plumbline.reviewer';

/** Whether files are shown, which the manifest asks before it offers to open all of them. */
export const HAS_FILES_CONTEXT_KEY = 'plumbline.reviewerHasFiles';

/** Whether the comparison in front can be compared without comments; the manifest asks for it. */
export const CAN_STRIP_CONTEXT_KEY = 'plumbline.canCompareWithoutComments';
/**
 * Set while comments are left out of the comparison in front: of one without comments whose own one is known, and of one that has nothing to
 * leave out while that is turned on.
 */
export const CAN_RETURN_CONTEXT_KEY = 'plumbline.canCompareWithComments';
/** Set while a comparison is in front that leads to a file on the disk. */
export const CAN_OPEN_FILE_CONTEXT_KEY = 'plumbline.canOpenComparedFile';

/**
 * The scheme of what names a tab with several files that lacks some; the manifest shows the buttons for the others by it. Nothing can be opened by
 * such an address. It stays as it is, or VS Code would bring tabs back without their buttons.
 */
export const CUT_REVIEW_SCHEME = 'plumbline-cut-review';

/** Names of the comments, by which the manifest gives them their buttons. */
export const COMMENTS = {
  controller: 'plumblineReviewComments',
  /** One that was not sent yet. */
  waiting: 'plumblineWaitingComment',
} as const;

/** After a view's id: the command of VS Code that shows the view. */
export const FOCUS_SUFFIX = '.focus';
