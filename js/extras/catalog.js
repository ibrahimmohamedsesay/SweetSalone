// What is for sale, and where. Prices are in New Leones (NLe). Edit names, prices and lists freely.
// Car and phone names are generic on purpose (no real brands): rename them here if you like.

// ---- food: Sierra Leonean dishes and dishes from other countries ----
export const FOOD = {
  cassava:   { name: 'Cassava leaf and rice', price: 45, hunger: .55, icon: '🍛', cuisine: 'Sierra Leonean', desc: 'Pounded cassava leaves cooked in palm oil with fish, over rice.' },
  plasas:    { name: 'Potato leaf (plasas) and rice', price: 45, hunger: .55, icon: '🍲', cuisine: 'Sierra Leonean', desc: 'Potato leaves stewed with smoked fish and palm oil.' },
  groundnut: { name: 'Groundnut stew and rice', price: 50, hunger: .55, icon: '🍛', cuisine: 'Sierra Leonean', desc: 'Rich peanut stew with chicken.' },
  jollof:    { name: 'Jollof rice and chicken', price: 70, hunger: .6, icon: '🍚', cuisine: 'Sierra Leonean', desc: 'Smoky tomato rice with grilled chicken and salad.' },
  okra:      { name: 'Okra soup and fufu', price: 55, hunger: .6, icon: '🥣', cuisine: 'Sierra Leonean', desc: 'Okra soup with fish and a ball of fufu.' },
  pepper:    { name: 'Fresh fish pepper soup', price: 80, hunger: .45, icon: '🐟', cuisine: 'Sierra Leonean', desc: 'Hot and peppery, with a whole barracuda steak.' },
  achekeh:   { name: 'Achekeh and grilled fish', price: 65, hunger: .55, icon: '🐟', cuisine: 'Sierra Leonean', desc: 'Cassava couscous with onions, grilled fish and pepper.' },
  akara:     { name: 'Akara (bean fritters)', price: 15, hunger: .2, icon: '🧆', cuisine: 'Sierra Leonean', desc: 'Crisp bean fritters with pepper sauce.' },
  plantain:  { name: 'Fried plantain and eggs', price: 30, hunger: .35, icon: '🍌', cuisine: 'Sierra Leonean', desc: 'Sweet fried plantain with a pepper omelette.' },
  roastcorn: { name: 'Roasted corn', price: 8, hunger: .15, icon: '🌽', cuisine: 'Sierra Leonean', desc: 'Corn roasted over charcoal.' },
  friedfish: { name: 'Fried fish and bread', price: 35, hunger: .4, icon: '🐟', cuisine: 'Sierra Leonean', desc: 'Crispy fried fish with fresh bread.' },
  burger:    { name: 'Beef burger and fries', price: 90, hunger: .55, icon: '🍔', cuisine: 'International', desc: 'Grilled beef, cheese and a pile of fries.' },
  pizza:     { name: 'Pizza (margherita)', price: 110, hunger: .6, icon: '🍕', cuisine: 'Italian', desc: 'Stone-baked, with mozzarella and basil.' },
  spaghetti: { name: 'Spaghetti bolognese', price: 95, hunger: .6, icon: '🍝', cuisine: 'Italian', desc: 'Spaghetti with slow-cooked meat sauce.' },
  caesar:    { name: 'Chicken Caesar salad', price: 85, hunger: .4, icon: '🥗', cuisine: 'International', desc: 'Crisp lettuce, grilled chicken, parmesan.' },
  club:      { name: 'Club sandwich', price: 75, hunger: .45, icon: '🥪', cuisine: 'International', desc: 'Triple-decker with chicken, egg and fries.' },
  fishchips: { name: 'Fish and chips', price: 100, hunger: .6, icon: '🍟', cuisine: 'British', desc: 'Battered fish with thick chips.' },
  steak:     { name: 'Grilled steak and vegetables', price: 180, hunger: .7, icon: '🥩', cuisine: 'International', desc: 'Pepper steak, roast potatoes, vegetables.' },
  curry:     { name: 'Chicken curry and rice', price: 95, hunger: .6, icon: '🍛', cuisine: 'Indian', desc: 'Mild chicken curry with basmati rice and naan.' },
  shawarma:  { name: 'Chicken shawarma', price: 60, hunger: .45, icon: '🌯', cuisine: 'Lebanese', desc: 'Wrapped with garlic sauce and pickles.' },
  mezze:     { name: 'Lebanese mezze platter', price: 130, hunger: .55, icon: '🥙', cuisine: 'Lebanese', desc: 'Hummus, tabbouleh, kebbe and warm bread.' },
  friedrice: { name: 'Chicken fried rice', price: 85, hunger: .55, icon: '🍚', cuisine: 'Chinese', desc: 'Wok-fried rice with chicken and vegetables.' },
  lobster:   { name: 'Grilled lobster and salad', price: 260, hunger: .7, icon: '🦞', cuisine: 'Seafood', desc: 'Fresh from the bay, with garlic butter.' },
  icecream:  { name: 'Ice cream (two scoops)', price: 35, hunger: .12, icon: '🍨', cuisine: 'Dessert', desc: 'Vanilla, chocolate or mango.' },
  cake:      { name: 'Chocolate cake', price: 40, hunger: .15, icon: '🍰', cuisine: 'Dessert', desc: 'A thick slice with cream.' },
};
export const DRINKS = {
  water:    { name: 'Bottled water', price: 5, icon: '💧', fatigue: 0, desc: 'Cold, from the cooler.' },
  cola:     { name: 'Soft drink', price: 10, icon: '🥤', fatigue: .03, desc: 'Fizzy, ice cold.' },
  gingerbr: { name: 'Ginger beer', price: 12, icon: '🍺', fatigue: .03, desc: 'Home-made, spicy and sweet.' },
  juice:    { name: 'Fresh juice (mango or pineapple)', price: 20, icon: '🍹', fatigue: .05, desc: 'Squeezed this morning.' },
  lager:    { name: 'Local lager', price: 25, icon: '🍺', alcohol: 1, desc: 'Cold lager.' },
  stout:    { name: 'Stout', price: 30, icon: '🍺', alcohol: 1, desc: 'Dark and heavy.' },
  palmwine: { name: 'Palm wine (poyo)', price: 15, icon: '🥥', alcohol: 1, desc: 'Fresh from the tree, sweet and mild.' },
  omole:    { name: 'Omole (strong local spirit)', price: 20, icon: '🥃', alcohol: 2, desc: 'Very strong. Careful.' },
  cocktail: { name: 'Cocktail of the day', price: 60, icon: '🍸', alcohol: 1, desc: 'Rum, lime and a little sunshine.' },
  coffee:   { name: 'Coffee', price: 25, icon: '☕', fatigue: .12, desc: 'Hot and strong.' },
};

// what the market women and street sellers carry
export const STREET_FOOD = ['akara', 'roastcorn', 'friedfish', 'plantain', 'cassava', 'jollof'];
export const BAR_DRINKS = ['lager', 'stout', 'palmwine', 'omole', 'cola', 'water', 'cocktail'];

// ---- cars (type = which model the game draws) ----
export const CARS = {
  okada:  { type: 'okada', name: 'Okada (motorbike)', price: 280, desc: 'Fast through traffic. Takes a passenger.' },
  keke:   { type: 'keke', name: 'Keke (three-wheeler)', price: 650, desc: 'Cheap and cheerful.' },
  taxi:   { type: 'taxi', name: 'Used taxi', price: 2800, desc: 'A reliable family saloon.' },
  jeep:   { type: 'jeep', name: 'Used 4x4', price: 6500, desc: 'Goes anywhere, even up the hill.' },
  sedan:  { type: 'sedan', name: 'Executive sedan', price: 9500, desc: 'Smooth and quiet. Leather seats.' },
  suv:    { type: 'suv', name: 'Prime SUV', price: 14000, desc: 'Roomy, tall and comfortable.' },
  gwagon: { type: 'gwagon', name: 'Boxy luxury 4x4', price: 38000, desc: 'A square-shouldered status symbol.' },
  sport1: { type: 'sport1', name: 'Red supercar', price: 85000, desc: 'Low, loud and very fast.' },
  sport2: { type: 'sport2', name: 'Yellow wedge supercar', price: 92000, desc: 'Sharp edges, wild top speed.' },
};
export const DEALERS = [
  { name: 'Freetown Motors', cars: ['okada', 'keke', 'taxi', 'jeep', 'sedan'], at: [-13.2343, 8.4878] },
  { name: 'Prestige Auto Centre', cars: ['sedan', 'suv', 'gwagon', 'sport1', 'sport2'], at: [-13.2895, 8.4805] },
  { name: 'Wilkinson Road Car Centre', cars: ['taxi', 'jeep', 'suv', 'gwagon', 'sedan'], at: [-13.2518, 8.4683] },
  { name: 'Aberdeen Supercar Gallery', cars: ['sport1', 'sport2', 'gwagon', 'suv'], at: [-13.2810, 8.4890] },
];

// ---- phones ----
export const PHONES = {
  basic:   { name: 'Basic phone', price: 90, cam: 0, desc: 'Calls and torch. No camera.' },
  budget:  { name: 'Budget smartphone', price: 600, cam: 1, desc: 'Photos and short videos.' },
  mid:     { name: 'Mid-range smartphone', price: 1800, cam: 2, desc: 'Good camera, nice screen.' },
  flag:    { name: 'Flagship smartphone', price: 6500, cam: 3, desc: 'Great camera, big battery.' },
  fold:    { name: 'Foldable smartphone', price: 14000, cam: 3, desc: 'Folds in half. Looks very expensive.' },
  cam:     { name: 'Camera-pro smartphone', price: 9500, cam: 4, desc: 'The best photos and video you can buy.' },
};
export const PHONE_SHOPS = [
  { name: 'Phone World', at: [-13.2343, 8.4850] },
  { name: 'Connect Mobile Centre', at: [-13.2518, 8.4670] },
  { name: 'Lumley Phone Hub', at: [-13.2900, 8.4745] },
  { name: 'Kissy Mobile Mart', at: [-13.1970, 8.4780] },
  { name: 'Aberdeen Tech Point', at: [-13.2800, 8.4915] },
];

// ---- general shops: the shopkeeper shows the shelves ----
export const SHOP_GOODS = {
  grocery: { title: 'Corner shop', items: [
    { id: 'g_bread', name: 'Fresh bread', price: 12, hunger: .2, icon: '🍞' },
    { id: 'g_rice', name: 'Bag of rice (2 kg)', price: 120, icon: '🍚', stock: 'rice' },
    { id: 'g_water', name: 'Bottled water', price: 5, icon: '💧', fatigue: 0 },
    { id: 'g_cola', name: 'Soft drink', price: 10, icon: '🥤', fatigue: .03 },
    { id: 'g_biscuit', name: 'Biscuits', price: 8, hunger: .12, icon: '🍪' },
    { id: 'g_airtime', name: 'Phone airtime NLe 20', price: 20, icon: '📶' },
    { id: 'g_torch', name: 'Torch', price: 60, icon: '🔦' },
    { id: 'g_radio', name: 'Pocket radio', price: 150, icon: '📻' },
  ] },
  clothes: { title: 'Clothes shop', items: [
    { id: 'c_tee', name: 'Printed T-shirt', price: 90, icon: '👕' },
    { id: 'c_gara', name: 'Tie-dye gara shirt', price: 350, icon: '👘' },
    { id: 'c_jeans', name: 'Jeans', price: 200, icon: '👖' },
    { id: 'c_cap', name: 'Cap', price: 60, icon: '🧢' },
    { id: 'c_shades', name: 'Sunglasses', price: 120, icon: '🕶️' },
    { id: 'c_shoes', name: 'Trainers', price: 300, icon: '👟' },
  ] },
  pharmacy: { title: 'Pharmacy', items: [
    { id: 'p_para', name: 'Paracetamol', price: 15, icon: '💊', heal: 15 },
    { id: 'p_bandage', name: 'First-aid kit', price: 80, icon: '🩹', heal: 60 },
    { id: 'p_vit', name: 'Vitamins', price: 40, icon: '🍊', heal: 10 },
    { id: 'p_net', name: 'Mosquito net', price: 70, icon: '🕸️' },
  ] },
};
export const HOTEL_ROOMS = [
  { id: 'std', name: 'Standard room', price: 180 },
  { id: 'dlx', name: 'Deluxe room (sea view)', price: 320 },
  { id: 'suite', name: 'Executive suite', price: 700 },
];
