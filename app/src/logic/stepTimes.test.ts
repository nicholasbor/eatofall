import { describe, expect, it } from '@jest/globals';

import { findTimes } from './stepTimes';

const found = (step: string) => findTimes(step).map((time) => [time.seconds, time.label]);

describe('findTimes', () => {
  it.each([
    ['Roast for 12 minutes.', 720, '12 min'],
    ['Roast for 12 min.', 720, '12 min'],
    ['Bake for 12 to 15 minutes.', 720, '12 to 15 min'],
    ['Bake 12-15 mins until golden.', 720, '12 to 15 min'],
    ['Bake 12–15 minutes.', 720, '12 to 15 min'],
    ['Cook 5 or 6 minutes.', 300, '5 to 6 min'],
    ['Simmer for 1 hour.', 3600, '1 h'],
    ['Braise for 1 hour 30 minutes.', 5400, '1 h 30 min'],
    ['Braise for 1 hour and 30 mins.', 5400, '1 h 30 min'],
    ['Braise for 1 1/2 hours.', 5400, '1 h 30 min'],
    ['Braise for 1½ hours.', 5400, '1 h 30 min'],
    ['Braise for 1.5 hours.', 5400, '1 h 30 min'],
    ['Bake for 50 minutes to 1 hour.', 3000, '50 min to 1 h'],
    ['Slow cook for 1 hour to 1 hour 30 minutes.', 3600, '1 h to 1 h 30 min'],
    ['Microwave for 30 seconds.', 30, '30 sec'],
    ['Fry for 1 minute 30 seconds.', 90, '1 min 30 sec'],
    ['Fry the garlic for a minute.', 60, '1 min'],
    ['Rest for five minutes, then slice.', 300, '5 min'],
    ['Chill for half an hour.', 1800, '30 min'],
    ['Bake for forty-five minutes.', 2700, '45 min'],
    ['Bake for twenty five minutes.', 1500, '25 min'],
    ['Cook for eighteen minutes.', 1080, '18 min'],
    ['Cook for between 5 and 7 minutes.', 300, '5 to 7 min'],
    ['Cook for 5 to 7 more minutes.', 300, '5 to 7 min'],
    ['Braise for one and a half hours.', 5400, '1 h 30 min'],
    ['Braise for an hour and a half.', 5400, '1 h 30 min'],
    ['Keep the lid on and simmer for 15 minutes.', 900, '15 min'],
    ['Keep stirring for 3 minutes.', 180, '3 min'],
    ['Add the leftover marinade and simmer for 5 minutes.', 300, '5 min'],
    ['Simmer, stirring every 5 minutes, for 20 minutes.', 1200, '20 min'],
    ['Rest for 5 minutes before serving.', 300, '5 min'],
    ['Cook for 10 minutes, or 2 minutes less than the packet says.', 600, '10 min'],
    ['Give it a 10-minute rest.', 600, '10 min'],
    ['Heat the oven to 200°C. Bake for 25 minutes.', 1500, '25 min'],
  ])('“%s”', (step, seconds, label) => {
    expect(found(step)).toEqual([[seconds, label]]);
  });

  it('finds several in one step, once each', () => {
    expect(found('Sear for 3 minutes, flip, sear for 3 minutes, then rest 5 minutes.')).toEqual([
      [180, '3 min'],
      [300, '5 min'],
    ]);
    expect(found('Fry 3 minutes, 2 minutes covered.')).toEqual([
      [180, '3 min'],
      [120, '2 min'],
    ]);
    expect(found('Boil the eggs for 7 minutes and the beans for 2 to 3 minutes.')).toEqual([
      [420, '7 min'],
      [120, '2 to 3 min'],
    ]);
  });

  it('starts a range at the lower time', () => {
    expect(findTimes('Bake for 12 to 15 minutes.')[0]).toEqual({
      seconds: 720,
      timer_label: '12 min',
      label: '12 to 15 min',
    });
  });

  it.each([
    'Keeps for 3 days in the fridge.',
    'Store in the fridge for up to 24 hours.',
    'Leftovers last 48 hours.',
    'Refrigerate within 2 hours.',
    'Eat within 1 hour.',
    'Use a cheese aged 12 months.',
    'Not for babies under 12 months old.',
    'Use a 24 hour old loaf.',
    'You can make this 2 hours ahead.',
    'Heat the oven to 180°C.',
    'Remove the lid 5 minutes before the end.',
    'Keep in the fridge for 24 hours.',
    'Cook for a few minutes.',
    'Fry, stirring every 2 minutes.',
    'Cut into 2 cm pieces, about 12 of them.',
    'Take a minimum of 3 minced cloves.',
    'Serve with 2 miniature loaves.',
    '',
  ])('ignores “%s”', (step) => {
    expect(found(step)).toEqual([]);
  });

  it('still finds the cooking time in a step that also talks about storing', () => {
    expect(found('Bake for 20 minutes. Keeps for 3 days.')).toEqual([[1200, '20 min']]);
    expect(found('Simmer for 10 minutes, stirring every 2 minutes.')).toEqual([[600, '10 min']]);
  });
});
