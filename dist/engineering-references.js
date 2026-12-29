// Only bibliographic metadata and our own claim boundaries are distributed.
// Undated material stays undated, even when a URL or a course has a year.
const checked='2026-12-29';
function source(id,title,authors,year,publisher,chapter,page,url,supportedClaims,dataScope,limitations,edition=null){
  return {id,title,authors,year,publisher,edition,doi:null,url,accessed:checked,
    license:'Link and factual citation only. No external text, artwork or datasets redistributed.',
    chapter,page,supportedClaims,dataScope,limitations};
}
const mit='Massachusetts Institute of Technology';
const cam='University of Cambridge';
const ocw='https://ocw.mit.edu/courses/3-11-mechanics-of-materials-fall-1999/';
export const engineeringReferences=[
  source('heatlab','Heat Treatment of Low-alloy Steels: Effects on Macroscopic Mechanical Properties',
    ['MIT Department of Mechanical Engineering'],null,mit,'2.002 Laboratory Module 5, Background','1–6, 18',
    'https://web.mit.edu/petron/Public/2.002_labs/Lab5/lab5_background_s07_4140.pdf',
    ['Transformation products depend on the path from austenite.','A pendulum loses potential energy during a notched impact test.'],
    'Heat treatment of steels and Charpy test principles','Losses and specimen geometry affect the result. The ideal pendulum does not give fracture toughness.'),
  source('fatigue','Fatigue',['David Roylance'],2001,mit,'3.11, cumulative damage','4–5',
    ocw+'f678e01017186c53d45845ad93c07938_MIT3_11F99_fatigue.pdf#page=5',
    ['Miner damage sums applied cycles divided by the corresponding cycles to failure.'],
    'Linear cumulative damage with specified fatigue data','No load sequence effects or material life curve supplied by this application.'),
  source('torsion','Shear and Torsion',['David Roylance'],2000,mit,'3.11, torsion of circular shafts','7–9',
    ocw+'0e0845a9e3abe430080eaffb0c5015ba_MIT3_11F99_torsion.pdf#page=8',
    ['Shaft shear varies as torque times radius divided by the polar second moment.'],
    'Uniform circular shaft, linear elasticity','Local notch multipliers in this exercise are assumptions. No shaft certification.'),
  source('bearing','Fundamentals of Fluid Film Journal Bearing Operation and Modeling',
    ['Minhui He','Hunter Cloud','James Byrne','Jose Vazquez'],2015,'Turbomachinery Laboratories, Texas A&M Engineering Experiment Station',
    'Turbomachinery and Pump Symposia, tutorial',null,
    'https://oaktrust.library.tamu.edu/items/60bb05ff-1876-45ca-b360-cd2c816dcbdf',
    ['Lubricant supply and thermal and mechanical deformation affect film performance.'],
    'Journal bearing theory and modelling considerations','The exercise specifies friction and temperature rises. It does not solve for film pressure or temperature.'),
  source('temper','Tempered Martensite',['H. K. D. H. Bhadeshia'],null,cam,'Introduction',null,
    'https://www.phase-trans.msm.cam.ac.uk/2004/Tempered.Martensite/tempered.martensite.html',
    ['During tempering carbon can segregate and form carbides.','Retained austenite can decompose.'],
    'Steel tempering mechanisms','Alloy composition and prior history matter. No kinetic constants adopted.'),
  source('carburising','What is carburising / carbonitriding?',['TWI'],null,'TWI','Technical knowledge, FAQs',null,
    'https://www.twi-global.com/technical-knowledge/faqs/faq-what-is-carburising-carbonitriding',
    ['Surface diffusion of carbon followed by quenching can harden low carbon steel at the surface.'],
    'Mechanism of steel case hardening','No case depth or hardness data transferred.'),
  source('defects','Manufacturing',['The Open University'],2019,'OpenLearn','2.7 Casting microstructure and defects',null,
    'https://www.open.edu/openlearn/science-maths-technology/design-innovation/manufacturing/content-section-2.7',
    ['Feeding liquid may compensate for contraction on solidification.','Dendrites, inclusions and pores can occur in cast material.'],
    'General casting mechanisms','A volume deficit cannot predict pore location. Graphite expansion is not modelled.','Updated 17 July 2019'),
  source('expansion','University Physics Volume 2',['Samuel J. Ling','William Moebs','Jeff Sanny'],2016,'OpenStax','1.3 Thermal Expansion',null,
    'https://openstax.org/books/university-physics-volume-2/pages/1-3-thermal-expansion',
    ['Small free length changes scale with initial length and temperature change.','Full restraint can produce thermal stress.'],
    'Linear expansion and uniaxial elasticity','Constant properties and uniform temperature. No constrained bore deformation or yielding.'),
  source('vickers','Vickers Hardness testing',['Materials Characterization Lab'],null,'University of Utah','Vickers hardness testing',null,
    'https://mcl.mse.utah.edu/vickers-hardness-testing/',
    ['For a square impression the hardness number is 0.1891 times force in N divided by the squared diagonal in mm.'],
    'Ideal equal diagonals only','This exercise assumes equal diagonals and ignores dwell, surface preparation and instrument errors.'),
  source('stressstrain','Stress-Strain Curves',['David Roylance'],2001,mit,'3.11, engineering and true stress','1–5',
    'https://web.mit.edu/course/3/3.11/www/modules/ss.pdf',
    ['Engineering stress and strain use the initial specimen area and length.','Necking limits the uniform extension assumption.'],
    'Tension test definitions','Slopes, yield, peak and fracture values used here are synthetic classroom inputs.')
];
