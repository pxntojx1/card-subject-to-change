import type { Gender, RegionId, Style } from '../types';
import type { Rng } from '../rng';

// Fictional name pools. Ring names are built from parts so the universe never
// reuses real performers.

const FIRST: Record<RegionId, { male: string[]; female: string[] }> = {
  usa: {
    male: ['Jake', 'Tyler', 'Marcus', 'Cody', 'Dalton', 'Wade', 'Brandon', 'Trent', 'Isaiah', 'Colt', 'Derek', 'Shane', 'Austin', 'Reggie', 'Hunter'],
    female: ['Kayla', 'Brooke', 'Jasmine', 'Tara', 'Madison', 'Raven', 'Destiny', 'Paige', 'Monica', 'Skye', 'Harper', 'Gina'],
  },
  canada: {
    male: ['Owen', 'Liam', 'Gavin', 'Tristan', 'Mathieu', 'Rory', 'Dylan', 'Kurt'],
    female: ['Chloe', 'Megan', 'Sophie', 'Gabrielle', 'Kendra', 'Avery'],
  },
  mexico: {
    male: ['Luis', 'Javier', 'Héctor', 'Ricardo', 'Andrés', 'Mauricio', 'Raúl', 'Emilio', 'Octavio', 'Ramiro'],
    female: ['Lucía', 'Ximena', 'Daniela', 'Marisol', 'Paola', 'Itzel', 'Renata'],
  },
  latam: {
    male: ['Mateo', 'Thiago', 'Bruno', 'Santiago', 'Felipe', 'Gonzalo', 'Rodrigo', 'Joaquín'],
    female: ['Valentina', 'Camila', 'Florencia', 'Agustina', 'Isadora', 'Luana'],
  },
  uk: {
    male: ['Callum', 'Rhys', 'Alfie', 'Declan', 'Harvey', 'Niall', 'Ewan', 'Toby'],
    female: ['Isla', 'Niamh', 'Freya', 'Imogen', 'Kerry', 'Rosie'],
  },
  europe: {
    male: ['Lukas', 'Jonas', 'Marco', 'Andrej', 'Pieter', 'Mikkel', 'Stefan', 'Matteo', 'Kacper'],
    female: ['Lena', 'Giulia', 'Ingrid', 'Zofia', 'Elodie', 'Alina'],
  },
  japan: {
    male: ['Takeru', 'Ryota', 'Kenji', 'Shingo', 'Daisuke', 'Hayato', 'Kazuki', 'Yuto', 'Masato'],
    female: ['Yuka', 'Rina', 'Asuka', 'Mei', 'Haruka', 'Natsuki'],
  },
  oceania: {
    male: ['Lachlan', 'Mitchell', 'Tane', 'Cooper', 'Brody', 'Sione'],
    female: ['Matilda', 'Aroha', 'Tahlia', 'Jade'],
  },
};

const LAST: Record<RegionId, string[]> = {
  usa: ['Cole', 'Maddox', 'Riggs', 'Steele', 'Banks', 'Carver', 'Holt', 'Jensen', 'Price', 'Rhodes', 'Vance', 'Bishop', 'Kane', 'Lockhart'],
  canada: ['Tremblay', 'MacLeod', 'Gagnon', 'Fraser', 'Boucher', 'Sinclair'],
  mexico: ['Ortega', 'Salinas', 'Villalobos', 'Cárdenas', 'Mendoza', 'Ibarra', 'Navarro', 'Fuentes'],
  latam: ['Barbosa', 'Quiroga', 'Herrera', 'Pereyra', 'Montes', 'Ferreira'],
  uk: ['Ashworth', 'Doyle', 'Hargreaves', 'Pemberton', 'Kerr', 'Whitlock'],
  europe: ['Brandt', 'Kowalczyk', 'Rossi', 'Novak', 'Lindqvist', 'De Vries', 'Weber'],
  japan: ['Tanaka', 'Kurosawa', 'Ishida', 'Morimoto', 'Fujiwara', 'Sakamoto', 'Hoshino'],
  oceania: ['Walker', 'Tuilagi', 'Henderson', 'Ngata', 'Brennan'],
};

const RING_ADJ = ['Iron', 'Wild', 'Silent', 'Golden', 'Crimson', 'Mad', 'Lucky', 'Venomous', 'Rocket', 'Savage', 'Royal', 'Midnight', 'Cosmic', 'Electric', 'Grim'];
const RING_NOUN_BY_STYLE: Record<Style, string[]> = {
  technician: ['Professor', 'Surgeon', 'Architect', 'Machine', 'Technician'],
  brawler: ['Bulldog', 'Butcher', 'Hammer', 'Outlaw', 'Brute'],
  highflyer: ['Falcon', 'Comet', 'Phantom', 'Sparrow', 'Jet'],
  powerhouse: ['Titan', 'Colossus', 'Bear', 'Mountain', 'Juggernaut'],
  allrounder: ['Ace', 'Phoenix', 'Maverick', 'Ronin', 'Spirit'],
  entertainer: ['Showman', 'Sensation', 'Prince', 'Diva', 'Superstar'],
  hardcore: ['Maniac', 'Psycho', 'Reaper', 'Wolverine', 'Cannibal'],
};
const LUCHA_PREFIX = ['El', 'La'];
const LUCHA_NOUN = ['Halcón', 'Místico Negro', 'Tormenta', 'Fantasma', 'Relámpago', 'Jaguar', 'Centella', 'Dragón Azul', 'Cometa', 'Espectro', 'Infierno', 'Pantera'];
const JP_RING = ['Kaze', 'Raijin', 'Shinobi', 'Tetsu', 'Ryu', 'Kabuki Kid', 'Ikazuchi', 'Oni'];

export function realName(rng: Rng, region: RegionId, gender: Gender): string {
  return `${rng.pick(FIRST[region][gender])} ${rng.pick(LAST[region])}`;
}

/**
 * Ring name: many workers use their (fictional) real name, others a gimmick
 * name flavoured by region and style.
 */
export function ringName(rng: Rng, region: RegionId, gender: Gender, style: Style): string {
  const roll = rng.next();
  if (region === 'mexico' && roll < 0.6) {
    const prefix = gender === 'female' ? 'La' : rng.pick(LUCHA_PREFIX.filter((p) => p === 'El'));
    return `${prefix} ${rng.pick(LUCHA_NOUN)}${rng.chance(0.25) ? ' Jr.' : ''}`;
  }
  if (region === 'japan' && roll < 0.3) {
    return `${rng.pick(JP_RING)} ${rng.pick(LAST.japan)}`;
  }
  if (roll < 0.55) return realName(rng, region, gender);
  if (roll < 0.8) return `${rng.pick(FIRST[region][gender])} "${rng.pick(RING_ADJ)}" ${rng.pick(LAST[region])}`;
  return `The ${rng.pick(RING_ADJ)} ${rng.pick(RING_NOUN_BY_STYLE[style])}`;
}
