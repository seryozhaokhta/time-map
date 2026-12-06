// People of culture, by the English Wikipedia title of their article; births,
// deaths and their places come from Wikidata. Roles group them on the map.
// `born`/`died` ({ year, approx, place, at, placeName }) stand in for what
// Wikidata lacks or gets wrong; either may give only the place. Those known
// only by when they worked have `fl` instead: one point on the map.

const group = (role, titles) => titles.map((wiki) => (typeof wiki === 'string' ? { wiki, role } : { role, ...wiki }))

export const PEOPLE = [
  ...group('writer', [
    { wiki: 'Enheduanna', born: { year: -2285, approx: true, place: 'Akkad (city)', at: [44.5, 33.1] }, died: { year: -2250, approx: true, place: 'Ur' } },
    { wiki: 'Homer', born: { year: -800, approx: true, place: 'Smyrna' }, died: { year: -701, approx: true, place: 'Ios' } },
    { wiki: 'Hesiod', born: { year: -750, approx: true, place: 'Ascra' }, died: { year: -650, approx: true, place: 'Boeotia' } },
    'Sappho', 'Aeschylus', 'Sophocles', 'Euripides', 'Herodotus', 'Thucydides', 'Qu Yuan', { wiki: 'Sima Qian', died: { place: null } },
    'Virgil', 'Ovid', 'Lucretius', { wiki: 'Kalidasa', fl: { year: 400, approx: true, place: 'Ujjain' } }, { wiki: 'Thiruvalluvar', fl: { year: 450, approx: true, place: 'Mylapore' } }, { wiki: 'Valmiki', fl: { year: -300, approx: true, place: 'Bithoor' } },
    'Li Bai', 'Du Fu', { wiki: 'Murasaki Shikibu', born: { year: 973, approx: true }, died: { year: 1014, approx: true } }, 'Sei Shōnagon', 'Ferdowsi', 'Omar Khayyam', 'Saadi Shirazi', 'Rumi', 'Hafez',
    'Jayadeva', 'Dante Alighieri', 'Petrarch', 'Giovanni Boccaccio', 'Geoffrey Chaucer', 'Christine de Pizan',
    'François Rabelais', 'Luís de Camões', 'Miguel de Cervantes', 'William Shakespeare', 'Molière', { wiki: 'John Milton', died: { place: 'London' } },
    { wiki: 'Matsuo Bashō', born: { place: 'Iga, Mie', placeName: { en: 'Iga Province', ru: 'провинция Ига' } }, died: { place: 'Osaka' } }, { wiki: 'Tulsidas', died: { place: 'Varanasi' } }, 'Kabir', 'Sor Juana Inés de la Cruz', 'Inca Garcilaso de la Vega', { wiki: "Wu Cheng'en", born: { place: "Huai'an", at: [119.14, 33.5] } }, 'Cao Xueqin',
    'Voltaire', 'Johann Wolfgang von Goethe', 'Friedrich Schiller', 'Jane Austen', { wiki: 'Mary Shelley', died: { place: 'London' } }, 'Lord Byron',
    'Alexander Pushkin', 'Mikhail Lermontov', 'Nikolai Gogol', 'Victor Hugo', 'Honoré de Balzac', 'Charles Dickens',
    'Edgar Allan Poe', 'Walt Whitman', 'Herman Melville', 'Gustave Flaubert', { wiki: 'Charles Baudelaire', born: { place: 'Paris' } }, 'Ivan Turgenev',
    { wiki: 'Fyodor Dostoevsky', born: { place: 'Moscow' } }, 'Leo Tolstoy', 'Anton Chekhov', 'Henrik Ibsen', { wiki: 'Mirza Ghalib', died: { place: 'Delhi' } }, 'José Martí', 'Rubén Darío',
    'Machado de Assis', 'Rabindranath Tagore', { wiki: 'Natsume Sōseki', born: { place: 'Tokyo', placeName: { en: 'Edo', ru: 'Эдо' } }, died: { place: 'Tokyo' } }, 'Lu Xun', 'Premchand', { wiki: 'Marcel Proust', died: { place: 'Paris' } }, 'James Joyce',
    { wiki: 'Franz Kafka', died: { place: 'Klosterneuburg', placeName: { en: 'Kierling', ru: 'Кирлинг' } } }, 'Virginia Woolf', 'T. S. Eliot', 'Rainer Maria Rilke', 'Thomas Mann', 'Anna Akhmatova',
    'Marina Tsvetaeva', { wiki: 'Osip Mandelstam', died: { place: 'Vladivostok' } }, 'Boris Pasternak', 'Mikhail Bulgakov', 'Vladimir Nabokov',
    'Federico García Lorca', 'Bertolt Brecht', 'Ernest Hemingway', 'William Faulkner', 'Jorge Luis Borges',
    'Pablo Neruda', 'Juan Rulfo', 'Gabriel García Márquez', 'Yasunari Kawabata', { wiki: 'Naguib Mahfouz', born: { place: 'Cairo' }, died: { place: 'Cairo' } }, 'Chinua Achebe',
    'Wole Soyinka', { wiki: 'Albert Camus', born: { place: 'Dréan', placeName: { en: 'Mondovi', ru: 'Мондови' } } }, { wiki: 'Simone de Beauvoir', born: { place: 'Paris' }, died: { place: 'Paris' } }, 'George Orwell', 'Aleksandr Solzhenitsyn', 'Joseph Brodsky',
    'Toni Morrison', 'Alexander Griboyedov',
  ]),
  ...group('thinker', [
    { wiki: 'Confucius', died: { place: 'Qufu' } }, { wiki: 'Laozi', born: { place: 'Luyi County', placeName: { en: 'Ku, state of Chu', ru: 'Ку, царство Чу' } } }, 'Gautama Buddha', { wiki: 'Mencius', born: { place: 'Zoucheng', placeName: { en: 'Zou', ru: 'Цзоу' } } }, 'Zhuang Zhou', 'Socrates', 'Plato', 'Aristotle', { wiki: 'Sun Tzu', died: { place: 'Suzhou', placeName: { en: 'Gusu', ru: 'Гусу' } } },
    'Cicero', 'Seneca the Younger', 'Marcus Aurelius', 'Augustine of Hippo', 'Boethius', 'Muhammad', 'Avicenna',
    'Averroes', 'Maimonides', { wiki: 'Thomas Aquinas', born: { place: 'Roccasecca' } }, 'Ibn Battuta', 'Ibn Khaldun', { wiki: 'Zhu Xi', died: { place: 'Nanping', placeName: { en: 'Jianyang', ru: 'Цзяньян' } } }, 'Niccolò Machiavelli',
    'Erasmus', 'Thomas More', 'Martin Luther', 'Michel de Montaigne', { wiki: 'René Descartes', born: { place: 'Descartes, Indre-et-Loire', placeName: { en: 'La Haye en Touraine', ru: 'Лаэ-ан-Турен' } } }, 'Baruch Spinoza',
    { wiki: 'Blaise Pascal', born: { place: 'Clermont-Ferrand' } }, 'Thomas Hobbes', 'John Locke', 'Jean-Jacques Rousseau', 'Immanuel Kant', 'Adam Smith',
    'Karl Marx', 'Friedrich Nietzsche', 'Sigmund Freud', { wiki: 'Hildegard of Bingen', died: { place: 'Bingen am Rhein' } },
  ]),
  ...group('scientist', [
    'Hippocrates', { wiki: 'Euclid', fl: { year: -300, approx: true, place: 'Alexandria' } }, 'Archimedes', 'Ptolemy', { wiki: 'Galen', died: { year: 216, approx: true } }, 'Zhang Heng', 'Aryabhata', 'Hypatia',
    'Al-Khwarizmi', 'Al-Biruni', 'Nicolaus Copernicus', 'Johannes Gutenberg', 'Galileo Galilei', 'Johannes Kepler',
    'Isaac Newton', 'Gottfried Wilhelm Leibniz', 'Mikhail Lomonosov', { wiki: 'Pliny the Elder', born: { place: 'Como', placeName: { en: 'Novum Comum', ru: 'Новум Комум' } } }, { wiki: 'Charles Darwin', born: { place: 'Shrewsbury' }, died: { place: 'Downe' } },
    'Dmitri Mendeleev', 'Marie Curie', 'Albert Einstein',
  ]),
  ...group('artist', [
    'Phidias', 'Giotto', 'Andrei Rublev', 'Leonardo da Vinci', 'Michelangelo', 'Raphael', 'Albrecht Dürer',
    'Mimar Sinan', 'Rembrandt', 'Diego Velázquez', 'Francisco Goya', { wiki: 'Katsushika Hokusai', born: { place: 'Tokyo', placeName: { en: 'Edo', ru: 'Эдо' } }, died: { place: 'Tokyo', placeName: { en: 'Edo', ru: 'Эдо' } } }, 'Claude Monet',
    'Vincent van Gogh', 'Paul Cézanne', 'Ilya Repin', { wiki: 'Pablo Picasso', died: { place: 'Mougins' } }, 'Wassily Kandinsky', 'Kazimir Malevich',
    'Frida Kahlo', 'Diego Rivera', 'Sergei Eisenstein', { wiki: 'Akira Kurosawa', born: { place: 'Tokyo' }, died: { place: 'Tokyo' } },
  ]),
  ...group('composer', [
    'Johann Sebastian Bach', 'George Frideric Handel', 'Wolfgang Amadeus Mozart', 'Ludwig van Beethoven',
    'Frédéric Chopin', 'Richard Wagner', 'Giuseppe Verdi', { wiki: 'Pyotr Ilyich Tchaikovsky', born: { place: 'Votkinsk' }, died: { place: 'Saint Petersburg' } }, 'Igor Stravinsky',
    'Dmitri Shostakovich',
  ]),
  ...group('explorer', ['Marco Polo', 'Zheng He', 'Christopher Columbus', 'Ferdinand Magellan', { wiki: 'Afanasy Nikitin', fl: { year: 1468, place: 'Tver' } }]),
]
