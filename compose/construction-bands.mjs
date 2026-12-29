// Construction ranges derived from calibration controls only.
export const bands = {
  aBowlProxy: {
    key: 'd',
    n: 12,
    ranges: {
      whiteArea0: [0.09321, 0.24169],
      zone2: [0.8192, 0.87667],
      counter0: [0.42222, 0.93421],
    },
  },
  aRoman: {
    key: 'a',
    n: 12,
    ranges: {
      whiteArea0: [0.04987, 0.14782],
      zone2: [0.28824, 0.68113],
      counter0: [0.59524, 1.32432],
    },
  },
  gClosed: {
    key: 'g',
    n: 8,
    ranges: {
      whiteArea0: [0.08547, 0.16691],
      zone2: [0.62586, 0.87963],
      counter0: [1.27907, 2.51852],
    },
  },
  gOpen: {
    key: 'g',
    n: 4,
    ranges: {
      whiteArea0: [0.04745, 0.18436],
      zone2: [0.72778, 0.84741],
      counter0: [0.62791, 0.93421],
    },
  },
}
