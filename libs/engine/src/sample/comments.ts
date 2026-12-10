/**
 * Invented comments for the sample cycles, one list for each of the
 * questionnaire's five comment questions, in the questionnaire's order. They
 * describe nobody: each is written so that it could be about anyone. Each list
 * is longer than the number of people who answer about any one person, so no
 * two of them write the same sentence about the same person.
 */
export const SAMPLE_COMMENTS: readonly (readonly string[])[] = [
  [
    'The summary after the planning meeting was short and told me exactly what I needed to do.',
    'When the release date moved, we heard about it two days late. Earlier would have helped.',
    'Explains the reason behind a decision, not just the decision, which makes it easier to accept.',
    'Sometimes long messages bury the one thing that needs an answer.',
    'Very good at checking that a quiet person in the room has had their say.',
    'Walked the support team through the change before it went live. That saved a lot of questions.',
    'Could say sooner when something is not going to be ready.',
    'Answers a question with the answer first and the background after, which I appreciate.',
    'Status updates are regular, though they could say more plainly what is at risk.',
    'Asked each of us what we had understood at the end of the kick-off. Two of us had it wrong, so it was worth it.',
    'In a tense review, repeated the other view back fairly before disagreeing with it.',
    'Notes from our one to ones arrive the same day and are always accurate.',
  ],
  [
    'Easy to approach with a half-formed idea. I never feel I am interrupting.',
    'Shares context freely, and writes things down so they are not lost.',
    'Can hold on to a first opinion a little too long before hearing others out.',
    'Disagrees in the open and then backs the decision once it is made.',
    'Always gives credit to the person who did the work.',
    'Pairing sessions are patient and I learn something every time.',
    'It would help to be invited into decisions earlier, not told after.',
    'Remembers what people are working on and asks how it is going.',
    'Good company on a hard day. Stays kind when the work is not going well.',
    'Sometimes takes a problem away to solve alone when the group could have helped.',
    'Treats a question from a new starter as seriously as one from a director.',
    'Straightforward to plan with. I always know where I stand.',
  ],
  [
    'Does best with a clear goal and room to get on with it.',
    'Takes on too much at once, and then the less visible work slips.',
    'Reliable. If it has been promised, it turns up.',
    'Calm during the outage last quarter and kept everyone focused on the next step.',
    'Too many meetings get in the way of the careful work this person is good at.',
    'Catches problems in review that the rest of us miss.',
    'Would benefit from saying no to lower priority requests.',
    'Works best when the reason for a deadline is explained, not just the date.',
    'Unclear ownership between teams slows things down more than anything else.',
    'Breaks a large piece of work into steps that others can pick up.',
    'Late changes of scope are what most often get in the way.',
    'A quiet morning without interruptions makes a visible difference to the result.',
  ],
  [
    'Keep running the short weekly catch-up. It keeps us all pointing the same way.',
    'Keep asking the awkward question in planning. It saves us later.',
    'Keep writing things down. The notes are the first place I look.',
    'Keep making time for new joiners.',
    'Keep being honest about what is and is not finished.',
    'Keep the steady, friendly tone under pressure.',
    'Keep sharing what went wrong as openly as what went well.',
    'Keep reviewing work quickly. It stops the rest of us waiting.',
    'Keep saying thank you in public. People notice.',
    'Keep checking in with the people who are affected before a change lands.',
    'Keep the short written plan at the start of each piece of work.',
    'Keep protecting time for the team to learn.',
  ],
  [
    'Hand over more. Others are ready to take things on.',
    'Give feedback closer to the moment, while it is still fresh.',
    'Ask for help earlier when a piece of work is stuck.',
    'Speak up more in larger meetings. The ideas are good and deserve to be heard.',
    'Leave more time for review before a deadline.',
    'Share plans while they are still rough, so we can shape them.',
    'Say no, or not yet, more often. The list is too long.',
    'Close the loop after a decision so we know what was chosen and why.',
    'Take a proper break after a long push. The team takes its lead from you.',
    'Give the reason with a request, so we can judge how urgent it is.',
    'Let a meeting end early when its work is done.',
    'Write the first draft sooner and let others improve it.',
  ],
];

/**
 * What a person writes about themselves on the same five questions, in the
 * first person, so that a self-assessment never reads as a colleague's remark.
 */
export const SAMPLE_OWN_COMMENTS: readonly (readonly string[])[] = [
  [
    'I think my written updates are clear. I am slower to say when a date is at risk.',
    'I explained the change of plan well to my own team, and less well to the teams around us.',
    'I am at my best one to one. In a large meeting I can lose the thread of my own point.',
  ],
  [
    'I hope I am easy to approach. I know I can go quiet when I am concentrating.',
    'I enjoy working things out with others, though I sometimes decide before I have asked.',
    'I try to share what I know as I go. I could ask for other views sooner.',
  ],
  [
    'A clear goal and a quiet morning help most. Too many things in progress at once gets in my way.',
    'I do my best work when I understand why it matters. Switching between tasks slows me down.',
    'Knowing who decides helps me. I lose time when that is unclear.',
  ],
  [
    'I should keep writing things down and sharing them early.',
    "I should keep making time to review other people's work properly.",
    'I should keep asking questions when something does not add up.',
  ],
  [
    'I could hand over more, and sooner.',
    'I could ask for help before a piece of work is late.',
    'I could say no to more of the small requests.',
  ],
];
