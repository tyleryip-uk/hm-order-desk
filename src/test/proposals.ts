/**
 * Hand-written proposals for the four sample conversations, written as the model should
 * return them. These are the expected answers for the Claude extraction (step 6).
 * Every quote is copied exactly from data/conversations.
 */

import type { ProposedQuote } from "@/lib/evidence/check";
import type { ProposedField } from "@/lib/spec/field";
import type { OrderProposal } from "@/lib/spec/build";

const q = (messageId: string, quote: string): ProposedQuote => ({ quote, messageId });
const none = <T extends string | number>(): ProposedField<T> => ({ value: null, evidence: [] });

export const emmaProposal: OrderProposal = {
  product: {
    widthMm: { value: 1000, evidence: [q("m1", "The space is 1000mm wide.")] },
    heightMm: { value: 550, evidence: [q("m3", "550mm high and 460mm deep it is")] },
    depthMm: { value: 460, evidence: [q("m3", "550mm high and 460mm deep it is")] },
    paintColour: { value: "Heron Grey", evidence: [q("m3", "We'd like it painted in Heron Grey")] },
    stoneTop: { value: "Carrara Marble", evidence: [q("m3", "with the Carrara Marble top")] },
    basin: { value: "Oval Undermount Basin", evidence: [q("m3", "Basin: the Oval Undermount Basin.")] },
    taps: {
      value: "Wall-mounted Mixer, Chrome",
      evidence: [q("m3", "Taps: Wall-mounted Mixer, Chrome – our plumber has already put the pipes in the wall.")],
    },
    waste: { value: "Click-clack Waste, Chrome", evidence: [q("m3", "And the Click-clack Waste, Chrome to match.")] },
  },
  partner: none(),
  deliveryTown: none(),
  deliveryWeek: none(),
  notes: [],
};

export const rajProposal: OrderProposal = {
  product: {
    widthMm: { value: 700, evidence: [q("m4", "width is 700mm, we measured twice lol")] },
    heightMm: { value: 500, evidence: [q("m6", "height 500 and depth 400 because the door swings in")] },
    depthMm: { value: 400, evidence: [q("m6", "height 500 and depth 400 because the door swings in")] },
    paintColour: {
      value: null,
      evidence: [q("m5", "colour wise the dark green one from your post")],
      candidates: ["Lichen Green", "Forest Green"],
    },
    stoneTop: { value: "Nero Marquina Marble", evidence: [q("m8", "my wife likes the Nero Marquina Marble")] },
    basin: { value: "Round Sit-on Basin", evidence: [q("m9", "and the round sit on basin please")] },
    taps: none(),
    waste: none(),
  },
  partner: none(),
  deliveryTown: none(),
  deliveryWeek: none(),
  notes: [],
};

export const sophieProposal: OrderProposal = {
  product: {
    widthMm: {
      value: 1300,
      evidence: [q("m3", "let's make it 1300mm wide and keep the double basins")],
      history: [{ value: 1100, evidence: [q("m1", "Width 1100mm please")] }],
    },
    heightMm: { value: 550, evidence: [q("m1", "550mm high")] },
    depthMm: { value: 520, evidence: [q("m1", "520mm deep")] },
    paintColour: { value: "Slate Navy", evidence: [q("m1", "Colour: Slate Navy.")] },
    stoneTop: {
      value: "Arabescato Marble",
      evidence: [q("m3", "Arabescato Marble please instead of the quartz")],
      history: [{ value: "White Quartz", evidence: [q("m1", "Top: White Quartz.")] }],
    },
    basin: {
      value: "Double Undermount Basins",
      evidence: [q("m1", "Double Undermount Basins"), q("m3", "keep the double basins")],
    },
    taps: {
      value: "Deck Mixer, Brushed Brass",
      quantity: 2,
      evidence: [q("m1", "Taps: Deck Mixer, Brushed Brass x2.")],
    },
    waste: { value: "Click-clack Waste, Brushed Brass", evidence: [q("m1", "Waste: Click-clack Waste, Brushed Brass.")] },
  },
  partner: none(),
  deliveryTown: none(),
  deliveryWeek: none(),
  notes: [],
};

export const danielProposal: OrderProposal = {
  product: {
    widthMm: { value: 900, evidence: [q("m2", "Looking for a 900mm vanity in Ink Black, 600 high, 460 deep")] },
    heightMm: { value: 600, evidence: [q("m2", "Looking for a 900mm vanity in Ink Black, 600 high, 460 deep")] },
    depthMm: { value: 460, evidence: [q("m2", "Looking for a 900mm vanity in Ink Black, 600 high, 460 deep")] },
    paintColour: { value: "Ink Black", evidence: [q("m2", "Looking for a 900mm vanity in Ink Black")] },
    stoneTop: { value: "Grey Terrazzo", evidence: [q("m5", "Stone top: Grey Terrazzo.")] },
    basin: { value: "Rectangular Undermount Basin", evidence: [q("m5", "Basin: Rectangular Undermount Basin.")] },
    taps: {
      value: "Wall-mounted Mixer, Brushed Brass",
      evidence: [
        q("m4", "our Brushed Brass finish is very close"),
        q("m5", "Brushed brass sounds good for the taps – wall-mounted please."),
      ],
      history: [{ value: "gold taps", evidence: [q("m3", "with gold taps if you do them?")] }],
    },
    waste: none(),
  },
  partner: { value: "Hart Interiors", evidence: [q("m1", "Our designer at Hart Interiors recommended you")] },
  deliveryTown: { value: "Leeds", evidence: [q("m5", "Delivery to our new flat in Leeds")] },
  deliveryWeek: { value: "the week of 18 January", evidence: [q("m5", "ideally in the week of 18 January")] },
  notes: [],
};
