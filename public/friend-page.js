// Runs friend.html. No sign-in, no requests: everything shown comes from the link.
import { drawFriend, readFriend } from './friend.js';

const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
drawFriend(document.getElementById('view-friend'), readFriend(location.search), h);
document.documentElement.dataset.ready = '1';
