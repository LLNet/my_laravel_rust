let current: Promise<unknown> = Promise.resolve();

/**
 * Pass to a Link's `viewTransition` to animate the visit, and remember the transition so the new page can
 * hold back heavy work, such as starting the home page's 3D city, until the animation is done.
 */
export function pageTransition(transition: ViewTransition) {
    current = transition.finished.catch(() => undefined);
}

/** Resolves once the running page transition, if any, has finished. */
export function afterPageTransition() {
    return current;
}
