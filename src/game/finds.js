// Things on board that no order mentions. Whoever pokes around finds them, and the report at the end keeps count.
const ALL = {
  letter: "your mother's letter",
  mirror: 'the mirror',
  porthole: 'the view from the porthole',
  chess: "somebody's game of chess",
  lighter: 'the lighter',
  photo: 'the photograph',
  ball: "Sinan's baseball",
  ukulele: 'the ukulele',
  radio: 'the other radio station',
  wash: 'the wash basin',
  cat: 'a cat called Radar',
  telly: 'the television',
  eggs: 'what the cook thinks of people who stare at eggs',
  gull: 'the sandwich thief',
  phone: 'the telephone',
  fish: 'a fish in the corridor',
};
const found = new Set();
export const find = (id) => {
  if (ALL[id]) found.add(id);
};
export const finds = () => {
  const left = Object.keys(ALL).filter((k) => !found.has(k));
  return { n: found.size, all: Object.keys(ALL).length, next: ALL[left[Math.floor(Math.random() * left.length)]] };
};
