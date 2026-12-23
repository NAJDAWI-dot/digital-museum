// Whether this visitor gets 3D in the museum itself. Asked once per page: the
// answer decides how much room each exhibit takes, so it can't change later.
import { hasGraphics } from '../film/gate';

let answer;
export function has3D() {
  if (answer === undefined) {
    const net = navigator.connection;
    answer = !net?.saveData && !/2g/.test(net?.effectiveType || '') && hasGraphics(true);
  }
  return answer;
}
