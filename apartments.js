// Digital Nest 3D Real Estate V8.6 — shared illustrative apartment data.
// Surface, position, rooms, and availability are DEMO data, not actual sales listings.
export const demoApartments = [
  { id: '101', floor: 1, area: 63, rooms: 'Two-room flat + study', status: 'free', x: -4.2, y: 7.7 },
  { id: '102', floor: 1, area: 58, rooms: 'One-bedroom flat', status: 'free', x: 4.2, y: 7.7 },
  { id: '201', floor: 2, area: 74, rooms: 'Two-bedroom flat', status: 'reserved', x: -4.2, y: 11.2 },
  { id: '202', floor: 2, area: 66, rooms: 'Two-bedroom flat', status: 'free', walk: true, plan: './assets/plans/apartment-202-floorplan-en.png', pdf: './assets/documentation/Apartment_202_Demo_Brochure_EN.pdf', x: 4.2, y: 11.2 },
  { id: '301', floor: 3, area: 81, rooms: 'One-bedroom flat', status: 'free', walk: true, plan: './assets/plans/apartment-301-floorplan-en.png', pdf: './assets/documentation/Apartment_301_Demo_Brochure_EN.pdf', x: -4.2, y: 14.7 },
  { id: '302', floor: 3, area: 59, rooms: 'One-bedroom flat', status: 'sold', x: 4.2, y: 14.7 },
];
export const statusNames = { free: 'Available', reserved: 'Reserved', sold: 'Sold' };
