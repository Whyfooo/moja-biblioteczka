// What the scanner runs on. Asked whenever a screen appears, because a window can change its size.

/** A mouse means a computer: photos come from the disk, there is no camera to hold over the books. */
export const isComputer = () => matchMedia('(pointer: fine)').matches;
/** Room for the photo and the magnifier side by side. The same width as in the CSS of .screen-desk in scan.html. */
export const hasDeskLayout = () => isComputer() && matchMedia('(min-width: 60rem)').matches;
