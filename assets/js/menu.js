const menuCategories = [
  {
    id: 'breakfast',
    name: 'Breakfast',
    subtitle: 'Served daily · Fresh island ingredients',
    type: 'food',
    items: [
      { name: 'Bacon Benedict Eggs', description: 'Crispy bacon, poached egg, and Béarnaise sauce.', price: '₱390', image: 'breakfast-bacon-benedict' },
      { name: 'Salmon Benedict Eggs', description: 'Salmon, poached egg, and Béarnaise sauce.', price: '₱590', image: 'breakfast-salmon-benedict', tag: 'Best Seller' },
      { name: 'Spinach Benedict Eggs', description: 'Spinach, poached egg, and Béarnaise sauce.', price: '₱360', image: 'breakfast-spinach-benedict', tag: 'Vegetarian' },
      { name: 'Fish Rice Bowl', description: 'Catch of the day in tempura, rice, egg, ponzu sauce, mango, pickled onion, and cucumber.', price: '₱350', image: 'breakfast-fish-rice' },
      { name: 'Chorizo Rice Bowl', description: 'Chorizo, rice, egg, baked eggplant, pickled radish, suka, and spring onion.', price: '₱360', image: 'breakfast-chorizo-rice', eyebrow: 'Filipino Favorite', priceNote: 'per serving' },
      { name: "Trogon's Tapsilog", description: 'Rice, egg, tomato, cucumber, and Sausalito beef tapa.', price: '₱330', image: 'breakfast-tapsilog' },
      { name: 'Bacon Omelette', description: 'Bacon, eggs, mozzarella, arugula, and sourdough, served with a side salad and sautéed potatoes.', price: '₱420', image: 'breakfast-bacon-omelette' },
      { name: 'Salmon Omelette', description: 'Salmon, eggs, cream cheese, sun-dried tomatoes, arugula, and brioche, served with a side salad and sautéed potatoes.', price: '₱600', image: 'breakfast-salmon-omelette' },
      { name: 'Veggie Omelette', description: 'Seasonal vegetables, eggs, arugula, and sourdough, served with a side salad and sautéed potatoes.', price: '₱340', image: 'breakfast-veggie-omelette', tag: 'Vegetarian' },
      { name: 'English Breakfast', description: 'Eggs, bacon, baked beans, beef sausage, grilled tomato, and brioche bread.', price: '₱520', image: 'breakfast-english' },
      { name: 'Pancakes with Fruits', description: 'Homemade pancakes with seasonal fruits, chocolate syrup, organic honey, or syrup.', price: '₱300', image: 'breakfast-pancakes' },
      { name: 'Ham & Cheese Pancakes', description: 'Homemade pancakes with prosciutto ham and mozzarella, served with a side salad.', price: '₱330', image: 'breakfast-ham-cheese-pancakes' },
      { name: 'Yogurt & Tropical Fruits with Granola', description: 'Homemade island yogurt with seasonal fruits, topped with cranberry and pumpkin seed granola.', price: '₱360', image: 'breakfast-yogurt-granola', tag: 'Vegetarian' },
      { name: 'Ham & Cheese Truffle', description: 'Prosciutto ham, mozzarella, arugula, and truffle butter.', price: '₱510', image: 'breakfast-ham-cheese-truffle', tag: 'Best Seller' },
      { name: 'Tropical Fruit Platter', description: "Fresh-cut seasonal fruits. Ask your server for today's selection.", price: '₱320', image: 'breakfast-tropical-fruit', tag: 'Vegan' }
    ]
  },
  {
    id: 'pizza',
    name: 'Pizza',
    subtitle: 'Homemade dough · Wood-fired · Available from 3 PM onwards',
    type: 'food',
    items: [
      { name: 'The Veggie One', description: 'Pomodoro sauce, mushrooms, mozzarella, and seasonal veggies.', price: '₱530', image: 'pizza-veggie', tag: 'Vegetarian' },
      { name: 'From Asturias', description: 'Pomodoro sauce, mozzarella, and homemade spicy chorizo.', price: '₱560', image: 'pizza-asturias' },
      { name: 'Hawaiian', description: 'Pomodoro sauce, prosciutto ham, pineapple, red bell pepper, mushrooms, and arugula.', price: '₱570', image: 'pizza-hawaiian', tag: 'Best Seller' },
      { name: 'Four Cheese', description: 'Pomodoro sauce, mozzarella, parmesan, blue cheese, and gouda.', price: '₱600', image: 'pizza-four-cheese' },
      { name: 'Horizon', description: 'Pomodoro sauce, mussels, prawns, and mozzarella cheese.', price: '₱580', image: 'pizza-horizon' },
      { name: 'Margherita', description: 'Pomodoro sauce, mozzarella cheese, oregano, and basil.', price: '₱440', image: 'pizza-margherita', tag: 'Vegetarian' },
      { name: 'Tartufata', description: 'Prosciutto ham, mozzarella, pomodoro sauce, truffle, and arugula.', price: '₱610', image: 'pizza-tartufata' },
      { name: 'Strati', description: 'Double pomodoro sauce, mozzarella, artisanal forest ham, red bell peppers, white onion, sliced tomato, garlic, basil, and oregano.', price: '₱730', image: 'pizza-strati', tag: 'New' }
    ],
    addOns: [
      ['Chorizo', '₱130'], ['Prosciutto Ham', '₱90'], ['Bacon', '₱120'], ['Red Bell Pepper', '₱50'],
      ['Onion', '₱50'], ['Mushroom', '₱60'], ['Arugula', '₱50'], ['Parmesan', '₱80'],
      ['Mozzarella', '₱120'], ['Blue Cheese', '₱60'], ['Gouda', '₱140'], ['Truffle', '₱50'],
      ['Pineapple', '₱60'], ['Basil', '₱40']
    ]
  },
  {
    id: 'specials',
    name: 'Monthly Specials',
    subtitle: "Chef's curated selection · Limited availability",
    type: 'food',
    items: [
      { name: 'Seafood Platter', description: 'Siargao mud crab, prawns, mussels in green sauce, and Rockefeller oysters, served with soy-dashi dip, homemade suka, and pipirrane.', price: '₱2,900', image: 'special-seafood-platter', tag: 'Best Seller' },
      { name: 'Glazed Pork Ribs', description: 'Slow-cooked pork ribs glazed with their own jus and spices, served with roasted corn and brown butter & chicharrón.', price: '₱790', image: 'special-glazed-pork-ribs' },
      { name: 'Rockefeller Oysters', description: 'Baked Siargao oysters, gratinated with Rockefeller sauce and mozzarella, finished with lemon zest.', price: '₱360 / ₱690', image: 'special-rockefeller-oysters', tag: 'Best Seller' },
      { name: 'Prawn Cocktail Salad', description: 'Prawns, lettuce, cocktail sauce, grated egg, garlic croutons, and orange zest.', price: '₱640', image: 'special-prawn-cocktail-salad' },
      { name: 'Octopus Carpaccio', description: 'Wild octopus, pipirrane, squid ink emulsion, paprika, and basil, served with papadum.', price: '₱550', image: 'special-octopus-carpaccio' },
      { name: 'Fish Tacos', description: 'Daily catch in tempura with corn tortillas, pico de gallo, grilled pineapple, jalapeños, and secret sauce. Served with chips or salad.', price: '₱530', image: 'special-fish-tacos' }
    ]
  },
  {
    id: 'crudos',
    name: 'Crudos',
    subtitle: 'Fresh preparations · Island and coastal flavors',
    type: 'food',
    items: [
      { name: 'Tuna Carpaccio', description: 'Sun-dried Italian tomatoes, pistachio, vinaigrette, Manchego cheese, and arugula.', price: '₱520', image: 'crudo-tuna-carpaccio' },
      { name: 'Ceviche “Kinilaw”', description: 'Catch of the day, prawns, mango, cucumber, and calamansi-coconut tiger milk.', price: '₱395', image: 'crudo-ceviche-kinilaw' },
      { name: 'Beef Carpaccio', description: 'Tenderloin, mustard emulsion, capers, arugula, pine nuts, truffle, and parmesan.', price: '₱790', image: 'crudo-beef-carpaccio' },
      { name: 'Salmon Tartare', description: 'Norwegian salmon with mango, sesame oil, pickled onion, furikake, and shichimi.', price: '₱660', image: 'crudo-salmon-tartare' },
      { name: 'Tuna Kimchi Toast', description: 'Marinated tuna, kimchi emulsion, and pickles on brioche bread.', price: '₱520', image: 'crudo-tuna-kimchi-toast' },
      { name: 'Steak Tartare · 160 g', description: 'US beef tenderloin, whole-grain mustard, AOVE, Perrins, Tabasco, and egg yolk, served with fries and salad.', price: '₱1,050', image: 'crudo-steak-tartare' }
    ]
  },
  {
    id: 'salads',
    name: 'Salads',
    subtitle: 'Fresh island produce · Prepared to order',
    type: 'food',
    items: [
      { name: 'Organic Arugula Salad', description: 'Siargao arugula, watermelon, grilled orange, pistachios, basil, and honey-mustard vinaigrette.', price: '₱440', image: 'salad-organic-arugula', tag: 'Vegetarian' },
      { name: 'Burrata Salad', description: 'Cherry tomatoes, burrata, romesco sauce, grilled pumpkin, red wine reduction, almonds, and arugula.', price: '₱820', image: 'salad-burrata', tag: 'Vegetarian' },
      { name: 'Pineapple Chicken Salad', description: 'Lettuce, parmesan, balsamic vinaigrette, grilled pineapple, chicken, grapes, peanuts, and croutons.', price: '₱550', image: 'salad-pineapple-chicken', tag: 'Best Seller' },
      { name: '“Horiatiki” Greek Salad', description: 'Bell pepper, cucumber, onion, tomato, feta cheese, oregano, extra-virgin olive oil, and balsamic.', price: '₱430', image: 'salad-horiatiki', tag: 'Vegetarian' },
      { name: 'Smoked Salmon Salad', description: 'Smoked salmon, lettuce, grilled mango, walnuts, grapefruit, vinaigrette, and mint.', price: '₱580', image: 'salad-smoked-salmon', tag: 'Best Seller' }
    ]
  },
  {
    id: 'mains',
    name: 'Mains',
    subtitle: 'Island seafood · Comforting favorites',
    type: 'food',
    items: [
      { name: 'Beef Noodle Soup', description: 'Beef brisket, rice noodles, poached egg, bok choy, shiitake, coriander, and beef broth infused with ginger, chili, and lemongrass.', price: '₱560', image: 'main-beef-noodle-soup' },
      { name: 'Cauliflower Curry', description: 'Coconut milk infused with fresh herbs, peanuts, lime, and romesco sauce. Served with rice.', price: '₱540', image: 'main-cauliflower-curry', tag: 'Vegetarian' },
      { name: 'Grilled Squid', description: 'Garlic, parsley, paprika, mashed potato, and seasonal veggies.', price: '₱510', image: 'main-grilled-squid' },
      { name: "Trogon's Fritter Platter", description: 'Mix of seafood in tempura, served with coleslaw, black alioli, and homemade suka. Good for two.', price: '₱1,030', image: 'main-fritter-platter' },
      { name: 'Salmon Fillet', description: 'Mashed potato, sautéed shiitake, beans, grilled red bell pepper, lemon-butter sauce, and tarragon.', price: '₱960', image: 'main-salmon-fillet', tag: 'Best Seller' },
      { name: 'Catch of the Day', description: 'Mashed potato, palapa, roasted garlic emulsion, beans, crispy leeks, and paprika.', price: '₱530', image: 'main-catch-of-day', tag: 'Best Seller' },
      { name: 'Pacifico Tuna', description: 'Ajo blanco, ponzu sauce, orange, pistachios, and basil.', price: '₱550', image: 'main-pacifico-tuna' },
      { name: 'Garlic Lobster · 350 g', description: 'Siargao lobster with garlic, chili, and parsley, served with sourdough bread.', price: '₱990', image: 'main-garlic-lobster' },
      { name: 'Slow-Cooked Pork Belly', description: 'Yuzu-dashi glazed, with pickled star fruit, chicharrón, young corn, and coriander. Served on a bed of garlic rice.', price: '₱540', image: 'main-slow-cooked-pork-belly', tag: 'Best Seller' },
      { name: 'Roasted Chicken', description: 'Served with garlic rice and smoked eggplant.', price: '₱530', image: 'main-roasted-chicken' }
    ]
  },
  {
    id: 'pasta',
    name: 'Pasta',
    subtitle: 'Made to order · Island seafood and Italian classics',
    type: 'food',
    items: [
      { name: 'Carbonara Pasta', description: 'Linguine, imported Italian guanciale, parmesan, pecorino, egg yolk, truffle, and basil.', price: '₱660', image: 'pasta-carbonara', tag: 'Best Seller' },
      { name: 'Seafood Pasta', description: 'Chili crab sauce, mussels, prawns, and catch of the day.', price: '₱640', image: 'pasta-seafood' }
    ]
  },
  {
    id: 'desserts',
    name: 'Desserts',
    subtitle: 'A sweet finish · Made in-house',
    type: 'food',
    items: [
      { name: 'Chocolate Cake', description: 'Homemade chocolate cake, brioche foam, and salted caramel ice cream.', price: '₱330', image: 'dessert-chocolate-cake' },
      { name: 'Crema Catalana', description: 'Crumble, diced orange, crema catalana foam, coconut sugar, and orange zest.', price: '₱290', image: 'dessert-crema-catalana', tag: 'Best Seller' },
      { name: 'Mango Float', description: 'Homemade Graham’s, condensada foam, fresh mango, and mango ice cream.', price: '₱290', image: 'dessert-mango-float', tag: 'Best Seller' },
      { name: "Trogon's Cheesecake", description: 'Cream cheese, strawberry coulis, cookies, and blueberry ice cream.', price: '₱330', image: 'dessert-cheesecake' }
    ]
  },
  {
    id: 'drinks',
    name: 'Drinks',
    subtitle: 'Fresh juices · Coffee · Cocktails · Local and imported beer',
    type: 'lists',
    groups: [
      { title: 'Fruit Shake', items: [{ name: 'Mango', price: '₱260', tag: 'Best Seller' }, { name: 'Pineapple, Watermelon, Banana', price: '₱240' }] },
      { title: 'Fruit Juice', items: [{ name: 'Mango', price: '₱230', tag: 'Best Seller' }, { name: 'Orange', price: '₱280' }, { name: 'Pineapple', price: '₱220' }, { name: 'Watermelon', price: '₱200' }, { name: 'Cucumber Lemon Cooler', price: '₱150' }, { name: 'Calamansi', price: '₱120' }] },
      { title: 'Coffee & Tea', items: [{ name: 'Brewed Coffee', price: '₱120' }, { name: 'Single Espresso', price: '₱120' }, { name: 'Double Espresso', price: '₱160' }, { name: 'Americano', price: '₱160' }, { name: 'Cappuccino', price: '₱180' }, { name: 'Spanish Latte', price: '₱180', tag: 'Best Seller' }, { name: 'Caffe Latte', price: '₱180', tag: 'Best Seller' }, { name: 'Ginger Tea', price: '₱160' }, { name: 'Iced Lemon Tea', price: '₱120' }] },
      { title: 'Water & Soda', items: [{ name: 'Bottled Water', price: '₱100' }, { name: 'Soda Water', price: '₱120' }, { name: 'Coke, Coke Zero, Sprite', price: '₱130' }] },
      { title: 'Add-ons', items: [{ name: 'Extra Shot', price: '₱100' }, { name: 'Oat Milk', price: '₱20' }, { name: 'Full Cream Milk', price: '₱20' }, { name: 'Soya Milk', price: '₱20' }] },
      { title: 'Classic Cocktails', items: [{ name: 'Amaretto Sour', note: 'Amaretto, lemon, sugar, egg white', price: '₱270' }, { name: 'Sangria', note: 'Red wine, brandy, sugar, triple sec, pomegranate', price: '₱320' }, { name: 'Negroni', note: 'London dry gin, Campari, sweet vermouth', price: '₱350' }, { name: 'Espresso Martini', note: 'Vodka, Kahlúa, coffee, sugar', price: '₱280' }, { name: 'Margarita', note: 'Tequila, lemon, sugar, triple sec', price: '₱270' }] },
      { title: 'Signature Cocktails', items: [{ name: 'Embrace of the Sun', note: 'Tequila, Morin Elderflower, orange, mango, pomegranate', price: '₱320' }, { name: 'Coco Mojito', note: 'Coconut rum, lime juice, lemon, mint leaves, soda', price: '₱280', tag: 'Best Seller' }, { name: 'Hang 10', note: 'Rum, gin, tequila, vodka, whisky, brandy, orange liqueur, pineapple, pomegranate', price: '₱300' }, { name: 'Strawberry Mango Basil Daiquiri', note: 'White rum, Monin strawberry, mango, basil, lemon, sugar', price: 'Glass ₱350 · Carafe ₱850' }] },
      { title: 'Beer', items: [{ name: 'San Miguel Pilsen', price: '₱120' }, { name: 'San Miguel Light', price: '₱120' }, { name: 'San Miguel Apple', price: '₱120' }, { name: 'Red Horse', price: '₱120' }, { name: 'Corona', price: '₱150' }, { name: 'Engkanto Lager', price: '₱190', tag: 'Best Seller' }, { name: 'Engkanto Honey Ale', price: '₱220', tag: 'Best Seller' }, { name: 'Engkanto Double IPA', price: '₱280' }] },
      { title: 'Mocktails', items: [{ name: 'Cranberry Sangria', note: 'Cranberry, orange, pineapple, lime, soda', price: '₱230' }, { name: 'Fruit Sunrise', note: 'Monin guava, orange, pineapple, pomegranate', price: '₱230' }] }
    ]
  },
  {
    id: 'wines',
    name: 'Wines',
    subtitle: 'Curated international wines · Glass and bottle service',
    type: 'wines',
    groups: [
      { title: 'Red Wine', regions: [
        { name: 'Australia', items: [{ name: '19 Crimes Cabernet Sauvignon (2022)', glass: '₱290', bottle: '₱1,320' }] },
        { name: 'Spain', items: [{ name: 'Marqués de Riscal Reserva Rioja (2022)', bottle: '₱1,980' }] },
        { name: 'USA', items: [{ name: 'Bread & Butter Napa Valley Cabernet Sauvignon (2022)', bottle: '₱2,140' }] },
        { name: 'France', items: [{ name: 'Pasquier Desvignes Châteauneuf-du-Pape (2020)', bottle: '₱3,280' }, { name: 'Château Soussans Margaux (2021)', bottle: '₱4,600' }] }
      ] },
      { title: 'White Wine', regions: [
        { name: 'Australia', items: [{ name: 'Jacobs Creek Chardonnay (2022)', glass: '₱290', bottle: '₱1,320' }] },
        { name: 'Spain', items: [{ name: 'Marqués de Riscal Verdejo, Rueda (2023)', bottle: '₱1,440' }] },
        { name: 'France', items: [{ name: 'M. Chapoutier Côtes du Rhône Grenache Blanc, Viognier & Rousanne (2022)', bottle: '₱1,560' }, { name: 'Le Grand Noir Sauvignon Blanc (2021)', bottle: '₱1,590' }] },
        { name: 'New Zealand', items: [{ name: "Saint Vicar's Choice Sauvignon Blanc (2023)", bottle: '₱1,800' }] }
      ] },
      { title: 'Sparkling Wine', regions: [{ name: 'Italy', items: [{ name: 'Martini Prosecco Spumante', bottle: '₱1,800' }] }] },
      { title: 'Rosé', regions: [{ name: 'France', items: [{ name: "Bistro Pays d'Oc Rosé", bottle: '₱1,400' }] }] }
    ]
  },
  {
    id: 'premium-cuts',
    name: 'Premium Cuts',
    subtitle: 'Premium cuts served with your choice of side · Allow 25–30 minutes for preparation',
    type: 'lists',
    groups: [
      { title: 'Premium Cuts', items: [
        { name: 'Australian Tomahawk · 1.2 kg', note: 'Premium Australian beef · Good for three · Includes two side dishes · 60-minute cooking time', price: '₱7,500' },
        { name: 'Wagyu Kitayama Rib Eye G6 · 250 g', note: 'Premium Philippine Wagyu Grade 6 · Served with any side dish', price: '₱3,000' },
        { name: 'F1 Japanese Rib Eye · 250 g', note: 'Premium Japanese Wagyu · Served with any side dish', price: '₱3,000' },
        { name: 'Wagyu Zabuton Gold Rib Eye · 250 g', note: 'Premium Japanese-Australian crossbred Wagyu · Served with any side dish', price: '₱2,900' },
        { name: 'Wagyu Kitayama Striploin G6 · 250 g', note: 'Premium Philippine Wagyu Grade 6 · Served with any side dish', price: '₱2,800' },
        { name: 'US Ebony Striploin · 250 g', note: 'Premium American beef · Served with any side dish', price: '₱1,500' }
      ] },
      { title: 'Sides', items: [
        { name: 'Potato Wedges', price: '₱260' }, { name: 'Grilled Vegetables', price: '₱220' },
        { name: 'Truffled Mash Potato', price: '₱250' }, { name: 'Organic Garlic Spinach', note: 'Sautéed organic spinach with garlic', price: '₱220' },
        { name: 'Sourdough Bread', note: 'Served with EVOO and balsamic vinegar', price: '₱160' },
        { name: 'Plain Rice', price: '₱90' }, { name: 'Garlic Rice', price: '₱110' }
      ] }
    ]
  }
];

const existingMenuPhotos = {
  'breakfast-bacon-benedict': 'breakfast-bacon-bene.jpg',
  'breakfast-salmon-benedict': 'breakfast-salmon-bene.jpg',
  'breakfast-english': 'breakfast-english.jpg',
  'breakfast-tropical-fruit': 'breakfast-fruit-platter.jpg',
  'pizza-four-cheese': 'pizza-four-cheese.jpg',
  'pizza-margherita': 'pizza-margherita.jpg',
  'special-octopus-carpaccio': '../f2.jpg',
  'salad-burrata': '../f3.jpg',
  'crudo-salmon-tartare': '../f6.jpg',
  'crudo-tuna-carpaccio': '../f8.jpg',
  'crudo-beef-carpaccio': '../f7.jpg'
};
const orderableMenuCategories = new Set([
  'Breakfast', 'Pizza', 'Pizza Add-ons', 'Monthly Specials', 'Crudos',
  'Salads', 'Mains', 'Pasta', 'Desserts',
  'Drinks · Fruit Shake', 'Drinks · Fruit Juice', 'Drinks · Coffee & Tea',
  'Drinks · Water & Soda', 'Drinks · Add-ons', 'Drinks · Classic Cocktails',
  'Drinks · Signature Cocktails', 'Drinks · Beer', 'Drinks · Mocktails',
  'Wines · Red Wine', 'Wines · White Wine', 'Wines · Sparkling Wine', 'Wines · Rosé',
  'Premium Cuts · Premium Cuts', 'Premium Cuts · Sides'
]);

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function createOrderButton(name, price, category, option = '', compact = false) {
  const button = createTextElement('button', `menu-add-button${compact ? ' menu-add-button--compact' : ''}`, compact ? '+ Add' : 'Add to order');
  button.type = 'button';
  if (!orderableMenuCategories.has(category)) {
    button.disabled = true;
    button.textContent = 'Unavailable online';
    button.title = 'Only published food items are available for online checkout.';
  }
  button.dataset.orderItem = 'true';
  button.dataset.itemName = name;
  button.dataset.itemPrice = price;
  button.dataset.itemCategory = category;
  button.dataset.itemOption = option;
  button.setAttribute('aria-label', `Add ${name}${option ? `, ${option}` : ''} to order`);
  return button;
}

function createQuantityStepper(name, price, category, option = '') {
  const isAvailable = orderableMenuCategories.has(category);

  const wrapper = document.createElement('div');
  wrapper.className = 'menu-qty-stepper';

  if (!isAvailable) {
    const unavail = createTextElement('span', 'menu-qty-unavailable', 'Unavailable online');
    unavail.title = 'Only published food items are available for online checkout.';
    wrapper.append(unavail);
    return wrapper;
  }

  // The cart composite ID used by global.js
  const cartId = [category, name, option || '', price].join('|');

  const minusBtn = document.createElement('button');
  minusBtn.type = 'button';
  minusBtn.className = 'menu-qty-btn menu-qty-btn--minus';
  minusBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  minusBtn.setAttribute('aria-label', `Remove one ${name}`);
  minusBtn.disabled = true;

  const qtyDisplay = createTextElement('span', 'menu-qty-value', '0');
  qtyDisplay.classList.add('is-zero');

  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'menu-qty-btn menu-qty-btn--plus';
  plusBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  plusBtn.setAttribute('aria-label', `Add one ${name}`);
  // The plus button triggers the global delegated click handler in global.js
  plusBtn.dataset.orderItem = 'true';
  plusBtn.dataset.itemName = name;
  plusBtn.dataset.itemPrice = price;
  plusBtn.dataset.itemCategory = category;
  plusBtn.dataset.itemOption = option || '';

  let qty = 0;

  function updateDisplay() {
    qtyDisplay.textContent = String(qty);
    minusBtn.disabled = qty <= 0;
    wrapper.classList.toggle('has-items', qty > 0);
    qtyDisplay.classList.toggle('is-zero', qty <= 0);
  }

  plusBtn.addEventListener('click', () => {
    qty++;
    updateDisplay();
  });

  minusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (qty > 0) {
      qty--;
      updateDisplay();
      // Use the cart's decrease action through its data attribute system
      const fakeBtn = document.createElement('button');
      fakeBtn.dataset.cartAction = qty === 0 ? 'remove' : 'decrease';
      fakeBtn.dataset.cartItem = cartId;
      document.body.append(fakeBtn);
      fakeBtn.click();
      fakeBtn.remove();
    }
  });

  // Sync with localStorage changes (cross-tab or clear cart)
  wrapper._syncQty = () => {
    try {
      const saved = JSON.parse(localStorage.getItem('trogons-perch-order-cart') || '{"items":[]}');
      const found = (saved.items || []).find(item => item.id === cartId);
      qty = found ? found.quantity : 0;
      updateDisplay();
    } catch { /* ignore */ }
  };

  wrapper.append(minusBtn, qtyDisplay, plusBtn);
  updateDisplay();
  return wrapper;
}

function createMenuCard(item, categoryName) {
  const card = document.createElement('article');
  card.className = 'menu-card';
  card.dataset.searchText = [
    categoryName, item.eyebrow, item.name, item.description, item.tag, item.price, item.priceNote
  ].filter(Boolean).join(' ');

  const image = document.createElement('img');
  image.className = 'menu-card__img';
  image.src = existingMenuPhotos[item.image]
    ? `../../../assets/images/menu/${existingMenuPhotos[item.image]}`
    : `../../../assets/images/menu/products/${item.image}.jpg`;
  image.alt = item.name;
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    image.alt = '';
    image.removeAttribute('src');
    image.classList.add('is-placeholder');
  }, { once: true });
  const imageWrap = document.createElement('div');
  imageWrap.className = 'menu-card__image-wrap';
  imageWrap.append(image);
  card.append(imageWrap);

  const body = document.createElement('div');
  body.className = 'menu-card__body';
  const tags = document.createElement('div');
  tags.className = 'menu-card__tags';
  if (item.tag) {
    const tag = createTextElement('span', 'menu-tag', item.tag);
    if (item.tag === 'Best Seller') tag.classList.add('menu-tag--bestseller');
    if (item.tag === 'Vegetarian') tag.classList.add('menu-tag--vegetarian');
    if (item.tag === 'Vegan') tag.classList.add('menu-tag--vegan');
    if (item.tag === 'New') tag.classList.add('menu-tag--new');
    tags.append(tag);
  }

  const orderRow = document.createElement('div');
  orderRow.className = 'menu-card__order-row';
  const priceRow = document.createElement('div');
  priceRow.className = 'menu-card__price-row';
  priceRow.append(createTextElement('span', 'menu-card__price',
    `${item.order_option && item.order_option !== item.price ? `${item.order_option} · ` : ''}${item.price}`));
  if (item.priceNote) {
    priceRow.append(createTextElement('span', 'menu-card__price-note', item.priceNote));
  }
  const controls = document.createElement('div');
  controls.className = 'menu-card__order-controls';
  const addButton = createOrderButton(item.name, item.price, categoryName, item.order_option || '', true);
  if (!addButton.disabled) addButton.textContent = 'Add';
  controls.append(
    createQuantityStepper(item.name, item.price, categoryName, item.order_option || ''),
    addButton
  );
  orderRow.append(priceRow, controls);
  body.append(
    createTextElement('span', 'menu-card__category', item.eyebrow || categoryName),
    tags,
    createTextElement('h3', 'menu-card__name', item.name),
    createTextElement('p', 'menu-card__desc', item.description),
    orderRow
  );
  card.append(body);
  return card;
}

function createMenuListGroup(group, categoryName, className = 'menu-drink-category') {
  const section = document.createElement('section');
  section.className = className;
  section.append(createTextElement('h3', 'menu-drink-category__title', group.title));

  group.items.forEach(item => {
    const row = document.createElement('div');
    row.className = 'menu-drink-item';
    row.dataset.searchText = [
      categoryName,
      group.title,
      item.name,
      item.note,
      item.tag,
      item.price,
      ...(Array.isArray(item.variants) ? item.variants.flatMap(variant => [variant.option, variant.price]) : []),
    ].filter(Boolean).join(' ');
    const content = document.createElement('div');
    content.className = 'menu-drink-item__content';
    content.append(createTextElement('span', 'menu-drink-item__name', item.name));
    if (item.note) content.append(createTextElement('span', 'menu-drink-item__note', item.note));
    if (item.tag) {
      const tag = createTextElement('span', 'menu-tag menu-tag--bestseller', item.tag);
      content.firstElementChild.append(' ', tag);
    }
    const category = `${categoryName} · ${group.title}`;
    const variants = Array.isArray(item.variants) ? item.variants : null;
    const priceText = variants
      ? variants.map((variant) => `${variant.option} ${variant.price}`).join(' · ')
      : item.price;
    row.append(content, createTextElement('span', 'menu-drink-item__price', priceText));
    if (variants) {
      variants.forEach((variant) => row.append(
        createOrderButton(item.name, variant.price, category, variant.option, true)
      ));
    } else {
      row.append(createOrderButton(item.name, item.price, category, '', true));
    }
    section.append(row);
  });
  return section;
}

function createWineGroup(group, categoryName) {
  const section = document.createElement('section');
  section.className = 'menu-wine-section';
  section.append(createTextElement('h3', 'menu-wine-section__title', group.title));

  const header = document.createElement('div');
  header.className = 'wine-price-header';
  header.append(
    createTextElement('span', '', 'Glass'),
    createTextElement('span', '', 'Bottle')
  );
  section.append(header);

  group.regions.forEach(region => {
    section.append(createTextElement('h4', 'menu-wine-origin', region.name));
    region.items.forEach(item => {
      const row = document.createElement('div');
      row.className = 'menu-wine-item';
      row.dataset.searchText = [categoryName, group.title, region.name, item.name, item.glass, item.bottle].filter(Boolean).join(' ');
      row.append(createTextElement('span', 'menu-wine-item__name', item.name));
      const prices = document.createElement('div');
      prices.className = 'menu-wine-item__prices';
      [
        ['Glass', item.glass],
        ['Bottle', item.bottle]
      ].forEach(([option, price]) => {
        const choice = document.createElement('div');
        choice.className = 'menu-wine-item__choice';
        choice.append(createTextElement('span', '', price || '—'));
        if (price) choice.append(createOrderButton(item.name, price, `${categoryName} · ${group.title}`, option, true));
        prices.append(choice);
      });
      row.append(prices);
      section.append(row);
    });
  });
  return section;
}

function catalogItemsWithOptions(items) {
  const grouped = new Map();
  items.forEach((item) => {
    let entry = grouped.get(item.name);
    if (!entry) {
      entry = {
        name: item.name,
        note: item.description || '',
        tag: item.tag || '',
        price: '',
        variants: [],
      };
      grouped.set(item.name, entry);
    }
    if (item.order_option) {
      entry.variants.push({ option: item.order_option, price: item.price });
    } else {
      entry.price = item.price;
    }
  });
  return Array.from(grouped.values()).map((item) => {
    if (item.variants.length === 0) delete item.variants;
    return item;
  });
}

function catalogWines(items) {
  const regions = new Map();
  items.forEach((item) => {
    const regionName = item.tag || 'Other';
    if (!regions.has(regionName)) regions.set(regionName, new Map());
    const wines = regions.get(regionName);
    let wine = wines.get(item.name);
    if (!wine) {
      wine = { name: item.name };
      wines.set(item.name, wine);
    }
    if (item.order_option === 'Glass') wine.glass = item.price;
    if (item.order_option === 'Bottle') wine.bottle = item.price;
  });
  return Array.from(regions, ([name, wines]) => ({
    name,
    items: Array.from(wines.values()),
  }));
}

async function loadAdminMenuItems() {
  const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const endpoint = isLocalDevelopment
    ? `http://${window.location.hostname}:8000/api/public/menu-catalog`
    : '../../../backend/api/public/menu-catalog.php';
  const response = await fetch(endpoint, { cache: 'no-store' });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`The menu catalog returned an unreadable response (${response.status}).`);
  }
  if (!response.ok || !result.success || !Array.isArray(result.items)) {
    throw new Error(result.message || 'The menu catalog could not be loaded.');
  }

  menuCategories.filter((entry) => entry.type === 'food').forEach((category) => {
    const managedItems = result.items.filter((item) => item.category === category.id);
    category.items = managedItems.map((item) => {
      const previous = category.items.find((entry) => entry.name === item.name) || {};
      return {
        ...previous,
        ...item,
        description: item.description || previous.description || '',
        image: item.image || previous.image || '',
        tag: item.tag || previous.tag || '',
      };
    });
  });

  const drinkCategory = menuCategories.find((entry) => entry.id === 'drinks');
  const drinkGroups = {
    drinks_fruit_shake: 'Fruit Shake',
    drinks_fruit_juice: 'Fruit Juice',
    drinks_coffee_tea: 'Coffee & Tea',
    drinks_water_soda: 'Water & Soda',
    drinks_add_ons: 'Add-ons',
    drinks_classic_cocktails: 'Classic Cocktails',
    drinks_signature_cocktails: 'Signature Cocktails',
    drinks_beer: 'Beer',
    drinks_mocktails: 'Mocktails',
  };
  Object.entries(drinkGroups).forEach(([catalogCategory, title]) => {
    const group = drinkCategory?.groups.find((entry) => entry.title === title);
    if (!group) return;
    group.items = catalogItemsWithOptions(
      result.items.filter((item) => item.category === catalogCategory)
    );
  });

  const wineCategory = menuCategories.find((entry) => entry.id === 'wines');
  const wineGroups = {
    wines_red_wine: 'Red Wine',
    wines_white_wine: 'White Wine',
    wines_sparkling_wine: 'Sparkling Wine',
    wines_rose: 'Rosé',
  };
  Object.entries(wineGroups).forEach(([catalogCategory, title]) => {
    const group = wineCategory?.groups.find((entry) => entry.title === title);
    if (!group) return;
    group.regions = catalogWines(
      result.items.filter((item) => item.category === catalogCategory)
    );
  });

  const premiumCategory = menuCategories.find((entry) => entry.id === 'premium-cuts');
  [
    ['premium_cuts', 'Premium Cuts'],
    ['premium_sides', 'Sides'],
  ].forEach(([catalogCategory, title]) => {
    const group = premiumCategory?.groups.find((entry) => entry.title === title);
    if (!group) return;
    group.items = catalogItemsWithOptions(
      result.items.filter((item) => item.category === catalogCategory)
    );
  });
}

function renderMenu() {
  const tabs = document.querySelector('#menu-tabs');
  const panels = document.querySelector('#menu-sections');
  if (!tabs || !panels) return;

  menuCategories.forEach((category, index) => {
    const tab = createTextElement('button', `menu-tab${index === 0 ? ' is-active' : ''}`, '');
    tab.id = `menu-tab-${category.id}`;
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.dataset.target = `menu-${category.id}`;
    tab.setAttribute('aria-selected', String(index === 0));
    tab.setAttribute('aria-controls', tab.dataset.target);
    tab.dataset.department = getMenuDepartment(category.id);
    tab.tabIndex = index === 0 ? 0 : -1;
    const icon = createTextElement('span', 'menu-tab__icon', '');
    icon.append(createMenuCategoryIcon(category.id));
    tab.append(icon, createTextElement('span', 'menu-tab__label', category.name));
    tabs.append(tab);

    const panel = document.createElement('section');
    panel.id = tab.dataset.target;
    panel.className = `menu-section${index === 0 ? ' is-visible' : ''}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.hidden = index !== 0;
    const header = document.createElement('div');
    header.className = 'menu-section__header';
    header.append(
      createTextElement('h2', 'menu-section__title', category.name),
      createTextElement('p', 'menu-section__subtitle', category.subtitle)
    );
    panel.append(header);

    if (category.type === 'food') {
      const grid = document.createElement('div');
      grid.className = 'menu-food-grid';
      category.items.forEach(item => grid.append(createMenuCard(item, category.name)));
      panel.append(grid);
      if (category.addOns) {
        const addOns = document.createElement('div');
        addOns.className = 'menu-addons';
        addOns.append(createTextElement('h4', 'menu-addons__title', `${category.name} Add-ons`));
        const list = document.createElement('div');
        list.className = 'menu-addons__list';
        category.addOns.forEach(([name, price]) => {
          const item = document.createElement('div');
          item.className = 'menu-addons__item';
          item.dataset.searchText = [category.name, 'add-on', name, price].join(' ');
          const details = document.createElement('span');
          details.append(document.createTextNode(`${name} `), createTextElement('strong', '', price));
          const controls = document.createElement('div');
          controls.className = 'menu-card__order-controls';
          controls.append(
            createQuantityStepper(name, price, `${category.name} Add-ons`),
            createOrderButton(name, price, `${category.name} Add-ons`, '', true)
          );
          item.append(details, controls);
          list.append(item);
        });
        addOns.append(list);
        panel.append(addOns);
      }
    } else {
      const grid = document.createElement('div');
      grid.className = category.type === 'wines' ? 'menu-wines-grid' : 'menu-drinks-columns';
      category.groups.forEach(group => {
        grid.append(category.type === 'wines'
          ? createWineGroup(group, category.name)
          : createMenuListGroup(group, category.name));
      });
      panel.append(grid);
    }
    panels.append(panel);
  });

  tabs.addEventListener('click', event => {
    const tab = event.target.closest('.menu-tab');
    if (!tab) return;
    activateMenuTab(tab);
  });
  tabs.addEventListener('keydown', event => {
    const visibleTabs = Array.from(tabs.querySelectorAll('.menu-tab:not([hidden])'));
    const currentIndex = visibleTabs.indexOf(document.activeElement);
    if (currentIndex < 0) return;
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % visibleTabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + visibleTabs.length) % visibleTabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = visibleTabs.length - 1;
    else return;
    event.preventDefault();
    visibleTabs[nextIndex].focus();
    activateMenuTab(visibleTabs[nextIndex]);
  });

  const previousButton = document.querySelector('.menu-tabs-control--previous');
  const nextButton = document.querySelector('.menu-tabs-control--next');
  previousButton?.addEventListener('click', () => {
    tabs.scrollBy({ left: -Math.max(120, tabs.clientWidth * 0.75), behavior: 'smooth' });
  });
  nextButton?.addEventListener('click', () => {
    tabs.scrollBy({ left: Math.max(120, tabs.clientWidth * 0.75), behavior: 'smooth' });
  });
  tabs.addEventListener('scroll', updateMenuTabControls, { passive: true });
  window.addEventListener('resize', updateMenuTabControls, { passive: true });

  setupDepartmentFilter(tabs);
  setupCatalogSearch(tabs);
  if (new URLSearchParams(window.location.search).has('reservation_reference')) {
    document.querySelector('.menu-dept-btn[data-dept="food"]')?.click();
  }
  updateMenuTabControls();

  // Sync all quantity steppers when cart changes (clear, remove from dialog, cross-tab)
  const syncSteppers = () => {
    document.querySelectorAll('.menu-qty-stepper').forEach(stepper => {
      if (typeof stepper._syncQty === 'function') stepper._syncQty();
    });
  };
  window.addEventListener('storage', syncSteppers);
  window.addEventListener('trogons-order-cart-updated', syncSteppers);
}

function getMenuDepartment(categoryId) {
  return categoryId === 'drinks' || categoryId === 'wines' ? 'drinks' : 'food';
}

function createMenuCategoryIcon(categoryId) {
  const paths = {
    breakfast: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M8 5v2m8-2v2"/>',
    pizza: '<circle cx="12" cy="12" r="9"/><path d="m12 12 6.4 6.4M12 12l-2-8.8M12 12l8.8-2"/>',
    specials: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14z"/>',
    crudos: '<path d="M3 12s3.2-5 9-5 9 5 9 5-3.2 5-9 5-9-5-9-5z"/><path d="m3 12-2-3v6l2-3zm9-2h.01"/>',
    salads: '<path d="M20 4C11 4 5 8 5 14a6 6 0 0 0 6 6c6 0 9-7 9-16z"/><path d="M4 21c2-5 6-9 12-12"/>',
    mains: '<path d="M7 3v7m-3-7v4a3 3 0 0 0 6 0V3m-3 7v11m10-18c-2 2-3 5-3 8h4v10m0-18v18"/>',
    pasta: '<path d="M4 4c5 0 3 5 8 5s3-5 8-5M4 9c5 0 3 5 8 5s3-5 8-5M4 14c5 0 3 5 8 5s3-5 8-5"/>',
    desserts: '<path d="M5 10h14l-2 11H7L5 10z"/><path d="M4 10h16M8 6a2 2 0 0 1 4 0c0 2-2 2-2 4m2-4a2 2 0 0 1 4 0c0 2-2 2-2 4"/>',
    drinks: '<path d="M8 22h8m-4-11v11M5 3h14l-7 8-7-8z"/>',
    wines: '<path d="M8 3h8v5a4 4 0 0 1-8 0V3zm4 9v9m-4 0h8"/>',
    'premium-cuts': '<path d="M12 22c4-2 7-5 7-10a7 7 0 0 0-14 0c0 5 3 8 7 10z"/><path d="M12 17c2-2 2-4 0-6-2 2-2 4 0 6z"/>'
  };
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '1.7');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = paths[categoryId] || paths.specials;
  return icon;
}

function setupDepartmentFilter(tabs) {
  const filter = document.querySelector('#menu-dept-filter');
  const rooms = document.querySelector('#menu-rooms');
  const catalog = document.querySelector('#menu-catalog');
  if (!filter || !rooms || !catalog) return;

  filter.addEventListener('click', event => {
    const button = event.target.closest('[data-dept]');
    if (!button) return;

    const department = button.dataset.dept;
    filter.querySelectorAll('[data-dept]').forEach(option => {
      const isActive = option === button;
      option.classList.toggle('is-active', isActive);
      option.setAttribute('aria-pressed', String(isActive));
    });

    filter.dataset.activeDepartment = department;
    rooms.hidden = department !== 'all' && department !== 'rooms';
    catalog.hidden = department === 'rooms';
    tabs.hidden = department === 'rooms';
    tabs.querySelectorAll('.menu-tab').forEach(tab => {
      tab.hidden = department !== 'all' && tab.dataset.department !== department;
    });
    updateMenuTabControls();

    if (department === 'rooms') {
      applyCatalogSearch(tabs);
      rooms.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const activeTab = department === 'all'
      ? tabs.querySelector('.menu-tab:not([hidden])')
      : tabs.querySelector('.menu-tab.is-active:not([hidden])') || tabs.querySelector('.menu-tab:not([hidden])');
    const searchIsActive = Boolean(normalizeCatalogSearch(
      document.querySelector('#menu-search-input')?.value.trim()
    ));
    if (searchIsActive) {
      if (activeTab) {
        tabs.querySelectorAll('.menu-tab').forEach(tab => {
          const isActive = tab === activeTab;
          tab.classList.toggle('is-active', isActive);
          tab.setAttribute('aria-selected', String(isActive));
          tab.tabIndex = isActive ? 0 : -1;
        });
      }
      applyCatalogSearch(tabs);
      return;
    }

    if (activeTab) activateMenuTab(activeTab);
    applyCatalogSearch(tabs);
  });
}

function normalizeCatalogSearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase();
}

function matchesCatalogSearch(element, terms) {
  const searchText = normalizeCatalogSearch(
    element.dataset.searchText || element.textContent
  );
  return terms.every(term => searchText.includes(term));
}

function setupCatalogSearch(tabs) {
  const form = document.querySelector('#menu-search-form');
  const input = document.querySelector('#menu-search-input');
  const clearButton = document.querySelector('#menu-search-clear');
  const roomList = document.querySelector('#menu-room-catalog');
  if (!form || !input || !clearButton || !roomList) return;

  form.addEventListener('submit', event => event.preventDefault());
  input.addEventListener('input', () => applyCatalogSearch(tabs));
  clearButton.addEventListener('click', () => {
    input.value = '';
    applyCatalogSearch(tabs);
    input.focus();
  });

  new MutationObserver(() => applyCatalogSearch(tabs)).observe(roomList, {
    childList: true,
  });
  applyCatalogSearch(tabs);
}

function applyCatalogSearch(tabs) {
  const input = document.querySelector('#menu-search-input');
  const clearButton = document.querySelector('#menu-search-clear');
  const status = document.querySelector('#menu-search-status');
  const filter = document.querySelector('#menu-dept-filter');
  const rooms = document.querySelector('#menu-rooms');
  const roomList = document.querySelector('#menu-room-catalog');
  const catalog = document.querySelector('#menu-catalog');
  const tabsShell = document.querySelector('.menu-tabs-shell');
  if (!input || !clearButton || !status || !filter || !rooms || !roomList || !catalog || !tabsShell) return;

  const query = normalizeCatalogSearch(input.value.trim());
  const terms = query.split(/\s+/).filter(Boolean);
  const department = filter.dataset.activeDepartment || 'all';
  clearButton.hidden = !query;

  if (!terms.length) {
    status.hidden = true;
    status.textContent = '';
    rooms.hidden = department !== 'all' && department !== 'rooms';
    catalog.hidden = department === 'rooms';
    tabs.hidden = department === 'rooms';
    tabsShell.hidden = department === 'rooms';
    tabs.querySelectorAll('.menu-tab').forEach(tab => {
      tab.hidden = department !== 'all' && tab.dataset.department !== department;
    });
    document.querySelectorAll(
      '#menu-room-catalog .menu-room-card, .menu-card, .menu-drink-item, .menu-wine-item, .menu-addons__item, .menu-drink-category, .menu-wine-section, .menu-addons'
    ).forEach(item => {
      item.hidden = false;
    });
    document.querySelectorAll('.menu-section').forEach(panel => {
      panel.setAttribute('role', 'tabpanel');
      panel.removeAttribute('aria-label');
      const tab = document.getElementById(panel.getAttribute('aria-labelledby'));
      const isActive = department !== 'rooms' &&
        tab?.classList.contains('is-active') &&
        !tab.hidden &&
        (department === 'all' || tab.dataset.department === department);
      panel.hidden = !isActive;
      panel.classList.toggle('is-visible', isActive);
    });
    return;
  }

  const canShowRooms = department === 'all' || department === 'rooms';
  const canShowFood = department === 'all' || department === 'food' || department === 'drinks';
  const roomCards = Array.from(roomList.querySelectorAll('.menu-room-card'));
  let roomMatches = 0;
  roomCards.forEach(card => {
    const matches = canShowRooms && matchesCatalogSearch(card, terms);
    card.hidden = !matches;
    if (matches) roomMatches++;
  });
  rooms.hidden = !canShowRooms || roomMatches === 0;

  tabsShell.hidden = true;
  tabs.hidden = true;
  let menuMatches = 0;
  document.querySelectorAll('.menu-section').forEach(panel => {
    const tab = document.getElementById(panel.getAttribute('aria-labelledby'));
    const categoryAllowed = canShowFood &&
      (department === 'all' || tab?.dataset.department === department);
    let panelMatches = 0;

    panel.querySelectorAll('.menu-card, .menu-drink-item, .menu-wine-item, .menu-addons__item').forEach(item => {
      const matches = categoryAllowed && matchesCatalogSearch(item, terms);
      item.hidden = !matches;
      if (matches) panelMatches++;
    });
    panel.querySelectorAll('.menu-drink-category, .menu-wine-section').forEach(group => {
      group.hidden = !group.querySelector('.menu-drink-item:not([hidden]), .menu-wine-item:not([hidden])');
    });
    panel.querySelectorAll('.menu-addons').forEach(group => {
      group.hidden = !group.querySelector('.menu-addons__item:not([hidden])');
    });

    panel.hidden = panelMatches === 0;
    panel.classList.toggle('is-visible', panelMatches > 0);
    panel.setAttribute('role', 'region');
    if (tab) panel.setAttribute('aria-label', `${tab.textContent.trim()} search results`);
    menuMatches += panelMatches;
  });

  catalog.hidden = !canShowFood || menuMatches === 0;
  const totalMatches = roomMatches + menuMatches;
  status.hidden = false;
  if (totalMatches === 0) {
    status.textContent = canShowRooms && canShowFood
      ? `No rooms or menu items found for "${input.value.trim()}".`
      : canShowRooms
        ? `No rooms found for "${input.value.trim()}".`
        : `No menu items found for "${input.value.trim()}".`;
  } else {
    status.textContent = canShowRooms && canShowFood
      ? `Found ${roomMatches} room${roomMatches === 1 ? '' : 's'} and ${menuMatches} menu item${menuMatches === 1 ? '' : 's'}.`
      : canShowRooms
        ? `Found ${roomMatches} room${roomMatches === 1 ? '' : 's'}.`
        : `Found ${menuMatches} menu item${menuMatches === 1 ? '' : 's'}.`;
  }
}

function activateMenuTab(activeTab) {
  const department = document.querySelector('#menu-dept-filter')?.dataset.activeDepartment || 'all';
  document.querySelectorAll('.menu-tab').forEach(tab => {
    const isActive = tab === activeTab;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
  });
  document.querySelectorAll('.menu-section').forEach(panel => {
    const isActive = panel.id === activeTab.dataset.target;
    const matchesDepartment = department === 'all' || activeTab.dataset.department === department;
    panel.classList.toggle('is-visible', isActive && matchesDepartment);
    panel.hidden = !isActive || !matchesDepartment;
  });
  revealMenuTab(activeTab);
  updateMenuTabControls();
  document.querySelector('.menu-tabs').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateMenuTabControls() {
  const tabs = document.querySelector('#menu-tabs');
  const previousButton = document.querySelector('.menu-tabs-control--previous');
  const nextButton = document.querySelector('.menu-tabs-control--next');
  if (!tabs || !previousButton || !nextButton) return;

  const canScroll = tabs.scrollWidth > tabs.clientWidth + 1;
  previousButton.hidden = !canScroll;
  nextButton.hidden = !canScroll;
  previousButton.disabled = tabs.scrollLeft <= 1;
  nextButton.disabled = tabs.scrollLeft + tabs.clientWidth >= tabs.scrollWidth - 1;
}

function revealMenuTab(tab) {
  const tabs = tab.closest('.menu-tabs');
  if (!tabs) return;

  const tabsRect = tabs.getBoundingClientRect();
  const tabRect = tab.getBoundingClientRect();
  const edgePadding = 8;
  if (tabRect.left < tabsRect.left + edgePadding) {
    tabs.scrollBy({ left: tabRect.left - tabsRect.left - edgePadding, behavior: 'smooth' });
  } else if (tabRect.right > tabsRect.right - edgePadding) {
    tabs.scrollBy({ left: tabRect.right - tabsRect.right + edgePadding, behavior: 'smooth' });
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    await loadAdminMenuItems();
  } catch (error) {
    console.error('[Menu Catalog] Could not load admin-managed items:', error);
    const message = createTextElement('p', 'menu-catalog-error', 'Some admin-managed menu items could not be loaded. Please try again later.');
    document.querySelector('#menu-sections')?.before(message);
  }
  renderMenu();
});
