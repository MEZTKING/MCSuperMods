/**
 * The check words (ADR 0162 D3 as found, D-j; B1476): MCSuperMods' own list of 1,024 plain
 * British English words, three to eight letters, and the three words both screens show once
 * the link is open.
 *
 * The words come from a hash of both key fingerprints and two random values exchanged with a
 * commitment (B1471's TQ10): the host sends the hash of its value, the guest sends its own
 * value, the host reveals its value. Someone who swapped a code must commit to a key before
 * seeing what decides the words, so each try matches about once in a billion and every try is
 * a failed join both people see. Three words of 1,024 carry 30 bits.
 *
 * @packageDocumentation
 */

import { sha256 } from './codes';

/**
 * The words in alphabetical order, each as the number of letters it shares with the word before
 * and the letters after them ("abbey", "able" are `0abbey2le`), in lines of any length.
 */
const LIST = `
0abbey2le1corn2re2tive3or1dder1gate2ent1larm2bum2der2gae2ley2mond2pine1mber2ple2ulet1nchor3ient2
gle2kle2them2vil1pple2ricot3on1rcade3h4er2ena2mour2row1spen1tlas2om2tic1urora2tumn1venue2ocado1w
ard1xle1zure0badge5r2gel3pipe2ke4r5y2lcony3lad4et4oon2mboo2nana3d3jo3ner2rge3ley3n3on3rel2sil4n3
ket3soon2th3on2y1each4on3d3k3m3n3r3ver2droom2ech3tle2ll3t2nch2ret3ry1icycle2rch3d2scuit3hop3on3t
ro1lade3nket3zer2imp2ossom3use2uebell1oard3t2bbin3cat2ld3t2nfire3net2ok3t2rder2ttle2ulder2w3l2x1
racket3mble3nch3ss3ve2ead3eze2ick3dge3ght3sk2ook4m2ush1ubble2cket4le2d2ffalo2gle2ild2lb2ndle3ny2
oy2rrow2sh2tter4on2zzard0cabbage3in3le2ctus2ddy3et2ke2lf3m2mel4ra3p2nal4ry3dle4y3oe4py3vas3yon2p
3e2ramel4van3bon3d4inal3eful3go3nival3pet3rot4y3t2shew3tle2t2ve4rn1edar2lery3lar4o2real1hain4r3l
k3mber3nnel3pel4ter3riot2eerful4se3f3rry3ss4t5nut2ick3mney3n3pmunk2ord4us1ider2nema2rcle4us2tade
l3rus3y1lam3rinet3y2ever2iff3mb2oak3ck3ud3ve5r1oach3st3t2balt3ble2coa4nut4on2ffee2in2llar2mb3et3
pass2ndor2okie3per2pper3se2ral3d3k3ner5t2smos3y2tton2unty3sin2ve2yote1rab3cker3dle3ne3ter3yon2ea
m3ek3st2icket3sp2ow4n2umpet2ystal1ube2ckoo2p3cake2rly3tain2shion3tard1ycle2mbal0dahlia2inty3sy2m
son2nce5r2rt2wn1eer2lta2nim2sert3k2w1iamond2nghy3ner2sc1ock2lphin2mino2nkey2odle3r2ve1ragon3w4er
2eam3ss2ift3zzle2um1uck2mpling2ne2sk0eager3le2rly3th2sel3y1cho2lair3ipse1el1gg1lbow2der2k2m1mber
2erald2u1ngine2velope0falcon2ncy2rm2st2wn1eather2nnel2rn3ret4y2stival1iddle2eld2g2nch2re4fly2sh1
jord1lag3me3nnel3pjack3sk2eece2int2oat3ck3wer2uffy3te2y1oam2g2ndue2rest3ge3k2ssil2untain2x1rame2
esco4h2iendly2og3st2uit1udge0gadget2laxy3leon5ry2rden3lic3net2te3her2zelle1ecko2m2ntle2yser1herk
in1iant2bbon2nger2raffe1lacier3d4e3ss2ide5r2obe3ve1nome1oat2blet2ld4en2ndola2ose2rge3illa2sling2
urd1rain3nd4ite4ola3pe3ss3vel2otto3ve3w1uitar2ll2mdrop0habit2mlet3mer4ock3ster2ppy2rbour3dy3p3ve
st2t3chet2ven2wk2zel5nut1eart3th5er2dge5hog2lium3met2rb3mit3on1ickory2ke2ll2ppo2ve1olly2ney2of3k
2rizon3n4et3se2tel2und3se1um3ble2sky2t1yacinth0ice1gloo2uana1mpala1ndigo2k2let1ris1sland1vory2y0
jackal4et2guar2m2r2smine2velin1elly2ster2tty2wel1igsaw1olly2urney1ug3gler2ice2mp2ngle0kayak1erne
l2strel2ttle2y1iln2nd2pper2te3ten2wi1nee2it2ot1oala0lace2dder3le2goon2ke2mb3p2ntern2pwing2rch3ge
3k2tch3tice2ugh3rel2va3ender2wn1eaf3p3rn2dge2mon3ur2ns3til2opard2tter4uce1ibrary2chen2lac3y2me2n
en2on2sten2vely2zard1lama1obster2cket3ust2dge2ft4y2llipop2tus2yal1ucky2te1ynx0macaw2gnet3pie2lla
rd2mmoth2natee3dolin3go3tis4le2ple2rble3ch3igold3ket3mot3sh2scot1eadow2erkat2lon2nd2rmaid3ry2sa2
teor1ighty2ld3l2nnow3t2rror2st4y2tten1ocha2dest2le2nkey3soon2on3se2saic3s2th2untain3se1uffin2g2l
berry2ral2seum3hroom3sel3tard0nail2pkin2rwhal1eat2ctar2st2t2wt1ickel2mble1oble2odle2vel1ut3meg0o
ak2r2sis2tmeal1cean3lot2topus1live1melette1nion1pal1range2bit2ca3hard4id2igami1sprey2trich1tter1
ven1wl1yster0paddle2ge2int2lace3m2ncake3da2per3rika2rcel3rot3sley4nip2sta4ry2th1each3nut3r4l2bbl
e2lican2ncil3guin2ony2pper2tal1heasant1iano2ccolo3kle2geon2llow2ne2rate2xel1lanet4k4t3te3y2um1oc
ket2em2lite3ka3len2nd3y2odle2pcorn3py2rch2ssum2tato3tery1rairie2etzel2imrose3sm2oud1udding2ffin2
mpkin2ppet2zzle0quail3rry4tz2een2iche4k3et3ll4t3nce0rabbit2ccoon2dar3ish2ft2in4bow3sin2pid5s2ttl
e2ven1ead4y2ed3f2indeer1ibbon2ce2ddle3e3ge2ng2ver1oad3m2bin3ot2cket2of3k3t2pe2se4mary3y2und2w2ya
l1uby2dder2n2stic0saffron2ge2il2lad3mon3sa3t2nd4al2pling2rdine2tchel2ucer3sage1carf2hool2one2rol
l1ea3horse3l3son2ed2quin2same1hadow3mrock2elf4l3rbet2ield3ny3p2oe3re3vel2rimp3ub1ilent3k3ver2mpl
e2ng1kate2etch2i2y3lark1led3ep5y2ope3th1mile2ooth6ie1nail2iff2ow4y1oap2cks2fa3t2lid2nnet2rbet1pa
de3niel3rk5ly4row2icy3der3n4ach3re2lash2onge3on2ring3out3uce1quash3id4rrel1table3ir3r4ling3tue2e
ady4m2one3ol3rk4m2ream4et3ing3oll3udel2urdy1ugar2ltana2mmer2n3dae3ny2per1wallow3n2eater2ift3m3ng
1ycamore0tabby3le5t2dpole2il2ll2rtan1ea3cup3pot2nt2rrier1himble3stle2orn2read3one3ush2under2yme1
idy2ger2le2mber2ny1oast2ffee2mato2paz2rtoise2ucan3gh2wel4r1rail4n3vel2eacle3e3llis2olley3ut2uffl
e3mpet1uba2lip2mble2ndra3nel2rnip3tle1weed2ig0umbrella1nicorn0valley2nilla2se1elvet2ssel1inegar2
olet4in1olcano3e0waffle2gon2llaby3nut3rus2nd4er2rbler3m2sp2ter2ve3y1easel1hale2eat3el2isper4tle1
ildcat3low2ndmill4ow3ter2se2tty1olf2mbat2od3l1ren2ite0yacht2k2rn1oung0zebra2sty1igzag2nc
`;

let words: readonly string[] | undefined;

/** The 1,024 check words, in alphabetical order. */
export function checkWordList(): readonly string[] {
  if (words === undefined) {
    const list: string[] = [];
    for (const [, shared, rest] of LIST.replace(/\s/g, '').matchAll(/(\d)([a-z]+)/g)) {
      list.push((list.at(-1) ?? '').slice(0, Number(shared)) + rest);
    }
    words = list;
  }
  return words;
}

const enc = new TextEncoder();

function joined(label: string, ...parts: readonly Uint8Array[]): Uint8Array {
  const head = enc.encode(label);
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, head.length));
  let at = 0;
  for (const part of [head, ...parts]) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** A fresh random value for the exchange, 16 bytes. */
export function newCheckValue(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(16));
}

/** The commitment the host sends before its value: a hash of the value. */
export function commitTo(value: Uint8Array): Promise<Uint8Array> {
  return sha256(joined('msm-together-commit-1', value));
}

/**
 * The three words for a link: from the host's and the guest's key fingerprints as this side
 * sees them and both values. Two sides that see the same keys show the same words; a swapped
 * key changes them.
 */
export async function checkWords(
  hostFingerprint: Uint8Array,
  guestFingerprint: Uint8Array,
  hostValue: Uint8Array,
  guestValue: Uint8Array,
): Promise<[string, string, string]> {
  const hash = await sha256(
    joined('msm-together-words-1', hostFingerprint, guestFingerprint, hostValue, guestValue),
  );
  const list = checkWordList();
  const bits =
    ((hash[0] ?? 0) << 22) | ((hash[1] ?? 0) << 14) | ((hash[2] ?? 0) << 6) | ((hash[3] ?? 0) >> 2);
  return [
    list[(bits >>> 20) & 1023] ?? '',
    list[(bits >>> 10) & 1023] ?? '',
    list[bits & 1023] ?? '',
  ];
}
