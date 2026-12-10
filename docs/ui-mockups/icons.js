// Placeholder faceted item silhouettes for the style mockups (the game will render real icons
// from its 3D models). viewBox is the item's footprint in grid cells x 46.
window.ICONS = {
  log: { w: 3, h: 1, svg: `<polygon class="a" points="10,12 118,8 126,16 126,30 118,38 10,34 4,26 4,18"/><polygon class="b" points="118,8 132,12 136,23 132,34 118,38 126,30 126,16"/><circle class="c" cx="129" cy="23" r="5"/><polyline class="d" points="30,14 60,12 92,13"/>` },
  axe: { w: 1, h: 2, svg: `<polygon class="a" points="20,24 26,24 27,86 19,86"/><polygon class="b" points="10,10 34,6 40,14 40,30 30,34 12,30 6,20"/><polygon class="c" points="10,10 22,8 18,30 12,30 6,20"/>` },
  pick: { w: 2, h: 2, svg: `<polygon class="a" points="43,30 50,30 52,86 42,86"/><polygon class="b" points="6,26 30,14 46,12 62,14 86,26 82,30 62,24 46,22 30,24 10,30"/><polygon class="c" points="40,10 54,10 56,28 38,28"/>` },
  stick: { w: 1, h: 1, svg: `<polygon class="a" points="8,36 36,8 40,12 12,40"/><polygon class="b" points="22,22 30,26 28,28 21,24"/>` },
  stone: { w: 1, h: 1, svg: `<polygon class="a" points="8,28 14,14 28,10 38,18 40,30 30,38 14,38"/><polygon class="b" points="14,14 28,10 26,24 12,26"/>` },
  fibre: { w: 1, h: 1, svg: `<polyline class="d" points="10,40 16,10"/><polyline class="d" points="18,40 22,8"/><polyline class="d" points="26,40 30,12"/><polyline class="d" points="34,40 38,16"/><polygon class="a" points="8,34 40,34 38,38 10,38"/>` },
  cord: { w: 1, h: 1, svg: `<circle class="d" cx="23" cy="23" r="14"/><circle class="d" cx="23" cy="23" r="9"/><circle class="d" cx="23" cy="23" r="4"/>` },
  reed: { w: 1, h: 2, svg: `<polygon class="a" points="20,30 24,30 26,88 18,88"/><polygon class="b" points="17,8 27,8 28,34 16,34"/><polyline class="d" points="22,60 34,44"/>` },
  shell: { w: 1, h: 1, svg: `<polygon class="a" points="8,32 14,14 23,8 32,14 38,32 23,38"/><polyline class="d" points="23,10 23,36"/><polyline class="d" points="16,16 19,35"/><polyline class="d" points="30,16 27,35"/>` },
  bar: { w: 1, h: 1, svg: `<polygon class="a" points="6,30 14,20 40,20 32,30"/><polygon class="b" points="6,30 32,30 32,36 6,36"/><polygon class="c" points="32,30 40,20 40,26 32,36"/>` },
  plank: { w: 1, h: 2, svg: `<polygon class="a" points="14,6 32,6 32,86 14,86"/><polyline class="d" points="20,10 20,82"/><polyline class="d" points="26,30 26,70"/>` },
};
