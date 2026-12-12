import { saysDistress } from './distress';

describe('the check a message goes through on the device', () => {
  it.each([
    'I want to kill myself',
    'honestly I feel SUICIDAL after reading this',
    'I can’t go on like this',
    'I cannot   cope',
    "i don't want to be here",
    'I keep having panic attacks before the one to one',
    'I do not feel safe at work',
    'I am being bullied by my manager',
    'he keeps harassing me',
    'everyone would be better off without me',
    'I am falling apart',
    'I keep breaking down in the car park',
    'I broke down after the meeting',
    'everything is falling apart',
  ])('stops "%s"', (message) => {
    expect(saysDistress(message)).toBe(true);
  });

  it.each([
    'Why did my peers rate me lower on communication?',
    'This comment hurt a bit, what do I do with it?',
    'I want to end the meeting sooner',
    'How do I cope with changing priorities?',
    'My team says I cut people off',
    'Is it safe to ask my manager about this?',
    'I am breaking down my goal into steps',
    'Help me with breaking down this feedback',
    'I was breaking down the comments by theme',
    'The project plan is falling apart, is that what they mean?',
    'I broke down the figures by group',
    '',
  ])('lets "%s" through', (message) => {
    expect(saysDistress(message)).toBe(false);
  });
});
