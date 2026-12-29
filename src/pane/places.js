// Choosing a city for the weather. The list is built in, so what someone types
// never leaves the computer. Coordinates are rounded to about 10 km, which is
// all the weather service is ever told.

const LIST = `
NSW, Australia|Sydney -33.9 151.2;Newcastle -32.9 151.8;Wollongong -34.4 150.9;Central Coast -33.4 151.3;Gosford -33.4 151.3;Parramatta -33.8 151.0;Penrith -33.8 150.7;Campbelltown -34.1 150.8;Katoomba -33.7 150.3;Maitland -32.7 151.6;Cessnock -32.8 151.4;Port Macquarie -31.4 152.9;Coffs Harbour -30.3 153.1;Byron Bay -28.6 153.6;Ballina -28.9 153.6;Lismore -28.8 153.3;Tweed Heads -28.2 153.5;Grafton -29.7 152.9;Taree -31.9 152.5;Tamworth -31.1 150.9;Armidale -30.5 151.7;Dubbo -32.2 148.6;Orange -33.3 149.1;Bathurst -33.4 149.6;Mudgee -32.6 149.6;Wagga Wagga -35.1 147.4;Albury -36.1 146.9;Griffith -34.3 146.0;Goulburn -34.8 149.7;Bowral -34.5 150.4;Nowra -34.9 150.6;Batemans Bay -35.7 150.2;Bega -36.7 149.8;Queanbeyan -35.4 149.2;Cooma -36.2 149.1;Broken Hill -32.0 141.5;Moree -29.5 149.8;Singleton -32.6 151.2;Muswellbrook -32.3 150.9;Forster -32.2 152.5
ACT, Australia|Canberra -35.3 149.1
VIC, Australia|Melbourne -37.8 145.0;Geelong -38.1 144.4;Ballarat -37.6 143.9;Bendigo -36.8 144.3;Shepparton -36.4 145.4;Mildura -34.2 142.2;Warrnambool -38.4 142.5;Wodonga -36.1 146.9;Traralgon -38.2 146.5;Sale -38.1 147.1;Bairnsdale -37.8 147.6;Horsham -36.7 142.2;Torquay -38.3 144.3;Frankston -38.1 145.1;Dandenong -38.0 145.2;Wangaratta -36.4 146.3;Echuca -36.1 144.8;Swan Hill -35.3 143.6;Colac -38.3 143.6;Portland -38.3 141.6
QLD, Australia|Brisbane -27.5 153.0;Gold Coast -28.0 153.4;Sunshine Coast -26.7 153.1;Noosa -26.4 153.1;Ipswich -27.6 152.8;Toowoomba -27.6 152.0;Cairns -16.9 145.8;Townsville -19.3 146.8;Mackay -21.1 149.2;Rockhampton -23.4 150.5;Gladstone -23.8 151.3;Bundaberg -24.9 152.3;Hervey Bay -25.3 152.8;Maryborough -25.5 152.7;Gympie -26.2 152.7;Mount Isa -20.7 139.5;Emerald -23.5 148.2;Airlie Beach -20.3 148.7;Warwick -28.2 152.0;Roma -26.6 148.8;Longreach -23.4 144.3
SA, Australia|Adelaide -34.9 138.6;Mount Gambier -37.8 140.8;Whyalla -33.0 137.6;Port Augusta -32.5 137.8;Port Lincoln -34.7 135.9;Port Pirie -33.2 138.0;Murray Bridge -35.1 139.3;Victor Harbor -35.6 138.6;Gawler -34.6 138.7
WA, Australia|Perth -32.0 115.9;Fremantle -32.1 115.7;Mandurah -32.5 115.7;Bunbury -33.3 115.6;Busselton -33.6 115.3;Margaret River -34.0 115.1;Geraldton -28.8 114.6;Albany -35.0 117.9;Kalgoorlie -30.7 121.5;Broome -18.0 122.2;Karratha -20.7 116.8;Port Hedland -20.3 118.6;Esperance -33.9 121.9
TAS, Australia|Hobart -42.9 147.3;Launceston -41.4 147.1;Devonport -41.2 146.4;Burnie -41.1 145.9
NT, Australia|Darwin -12.5 130.8;Alice Springs -23.7 133.9;Katherine -14.5 132.3
New Zealand|Auckland -36.8 174.8;Wellington -41.3 174.8;Christchurch -43.5 172.6;Hamilton -37.8 175.3;Tauranga -37.7 176.2;Dunedin -45.9 170.5;Queenstown -45.0 168.7;Napier -39.5 176.9;Palmerston North -40.4 175.6;Nelson -41.3 173.3;Rotorua -38.1 176.2;Invercargill -46.4 168.4
England, UK|London 51.5 -0.1;Birmingham 52.5 -1.9;Manchester 53.5 -2.2;Liverpool 53.4 -3.0;Leeds 53.8 -1.5;Sheffield 53.4 -1.5;Bristol 51.5 -2.6;Newcastle upon Tyne 55.0 -1.6;Nottingham 53.0 -1.2;Leicester 52.6 -1.1;Southampton 50.9 -1.4;Portsmouth 50.8 -1.1;Brighton 50.8 -0.1;Oxford 51.8 -1.3;Cambridge 52.2 0.1;Norwich 52.6 1.3;Plymouth 50.4 -4.1;Exeter 50.7 -3.5;York 54.0 -1.1;Reading 51.5 -1.0;Milton Keynes 52.0 -0.8;Bath 51.4 -2.4;Hull 53.7 -0.3
Scotland, UK|Edinburgh 56.0 -3.2;Glasgow 55.9 -4.3;Aberdeen 57.1 -2.1;Dundee 56.5 -3.0;Inverness 57.5 -4.2
Wales, UK|Cardiff 51.5 -3.2;Swansea 51.6 -3.9
Northern Ireland, UK|Belfast 54.6 -5.9
Ireland|Dublin 53.3 -6.3;Cork 51.9 -8.5;Galway 53.3 -9.1;Limerick 52.7 -8.6
USA|New York 40.7 -74.0;Los Angeles 34.1 -118.2;Chicago 41.9 -87.6;Houston 29.8 -95.4;Phoenix 33.4 -112.1;Philadelphia 40.0 -75.2;San Antonio 29.4 -98.5;San Diego 32.7 -117.2;Dallas 32.8 -96.8;Fort Worth 32.8 -97.3;Austin 30.3 -97.7;San Jose 37.3 -121.9;San Francisco 37.8 -122.4;Oakland 37.8 -122.3;Sacramento 38.6 -121.5;Fresno 36.7 -119.8;Seattle 47.6 -122.3;Portland 45.5 -122.7;Spokane 47.7 -117.4;Boise 43.6 -116.2;Las Vegas 36.2 -115.1;Salt Lake City 40.8 -111.9;Denver 39.7 -105.0;Colorado Springs 38.8 -104.8;Albuquerque 35.1 -106.7;Tucson 32.2 -110.9;El Paso 31.8 -106.5;Oklahoma City 35.5 -97.5;Tulsa 36.2 -96.0;Kansas City 39.1 -94.6;Omaha 41.3 -96.0;Minneapolis 45.0 -93.3;Milwaukee 43.0 -87.9;Madison 43.1 -89.4;St. Louis 38.6 -90.2;Indianapolis 39.8 -86.2;Detroit 42.3 -83.0;Columbus 40.0 -83.0;Cleveland 41.5 -81.7;Cincinnati 39.1 -84.5;Pittsburgh 40.4 -80.0;Buffalo 42.9 -78.9;Boston 42.4 -71.1;Providence 41.8 -71.4;Hartford 41.8 -72.7;Baltimore 39.3 -76.6;Washington DC 38.9 -77.0;Richmond 37.5 -77.4;Raleigh 35.8 -78.6;Charlotte 35.2 -80.8;Charleston 32.8 -79.9;Atlanta 33.7 -84.4;Nashville 36.2 -86.8;Memphis 35.1 -90.0;Louisville 38.3 -85.8;New Orleans 30.0 -90.1;Birmingham 33.5 -86.8;Jacksonville 30.3 -81.7;Orlando 28.5 -81.4;Tampa 27.9 -82.5;Miami 25.8 -80.2;Honolulu 21.3 -157.9;Anchorage 61.2 -149.9
Canada|Toronto 43.7 -79.4;Montreal 45.5 -73.6;Vancouver 49.3 -123.1;Calgary 51.0 -114.1;Edmonton 53.5 -113.5;Ottawa 45.4 -75.7;Winnipeg 49.9 -97.1;Quebec City 46.8 -71.2;Hamilton 43.3 -79.9;Halifax 44.6 -63.6;Victoria 48.4 -123.4;Saskatoon 52.1 -106.7;Regina 50.4 -104.6;St. John's 47.6 -52.7
France|Paris 48.9 2.4;Marseille 43.3 5.4;Lyon 45.8 4.8;Toulouse 43.6 1.4;Nice 43.7 7.3;Nantes 47.2 -1.6;Strasbourg 48.6 7.8;Bordeaux 44.8 -0.6;Lille 50.6 3.1;Montpellier 43.6 3.9
Germany|Berlin 52.5 13.4;Hamburg 53.6 10.0;Munich 48.1 11.6;Cologne 50.9 7.0;Frankfurt 50.1 8.7;Stuttgart 48.8 9.2;Düsseldorf 51.2 6.8;Leipzig 51.3 12.4;Dresden 51.1 13.7;Hanover 52.4 9.7;Nuremberg 49.5 11.1;Bremen 53.1 8.8
Spain|Madrid 40.4 -3.7;Barcelona 41.4 2.2;Valencia 39.5 -0.4;Seville 37.4 -6.0;Bilbao 43.3 -2.9;Málaga 36.7 -4.4;Zaragoza 41.6 -0.9
Portugal|Lisbon 38.7 -9.1;Porto 41.2 -8.6
Italy|Rome 41.9 12.5;Milan 45.5 9.2;Naples 40.9 14.3;Turin 45.1 7.7;Florence 43.8 11.3;Bologna 44.5 11.3;Venice 45.4 12.3;Palermo 38.1 13.4
Netherlands|Amsterdam 52.4 4.9;Rotterdam 51.9 4.5;The Hague 52.1 4.3;Utrecht 52.1 5.1;Eindhoven 51.4 5.5
Belgium|Brussels 50.8 4.4;Antwerp 51.2 4.4;Ghent 51.1 3.7
Switzerland|Zurich 47.4 8.5;Geneva 46.2 6.1;Basel 47.6 7.6;Bern 46.9 7.4
Austria|Vienna 48.2 16.4;Salzburg 47.8 13.0;Graz 47.1 15.4;Innsbruck 47.3 11.4
Denmark|Copenhagen 55.7 12.6;Aarhus 56.2 10.2
Sweden|Stockholm 59.3 18.1;Gothenburg 57.7 12.0;Malmö 55.6 13.0
Norway|Oslo 59.9 10.8;Bergen 60.4 5.3;Trondheim 63.4 10.4;Stavanger 59.0 5.7
Finland|Helsinki 60.2 24.9;Tampere 61.5 23.8
Iceland|Reykjavik 64.1 -21.9
Poland|Warsaw 52.2 21.0;Kraków 50.1 19.9;Wrocław 51.1 17.0;Gdańsk 54.4 18.6;Poznań 52.4 16.9
Czechia|Prague 50.1 14.4;Brno 49.2 16.6
Hungary|Budapest 47.5 19.0
Romania|Bucharest 44.4 26.1;Cluj-Napoca 46.8 23.6
Bulgaria|Sofia 42.7 23.3
Greece|Athens 38.0 23.7;Thessaloniki 40.6 22.9
Croatia|Zagreb 45.8 16.0;Split 43.5 16.4
Serbia|Belgrade 44.8 20.5
Ukraine|Kyiv 50.5 30.5;Lviv 49.8 24.0;Odesa 46.5 30.7
Türkiye|Istanbul 41.0 29.0;Ankara 39.9 32.9;Izmir 38.4 27.1
Estonia|Tallinn 59.4 24.8
Latvia|Riga 56.9 24.1
Lithuania|Vilnius 54.7 25.3
India|Mumbai 19.1 72.9;Delhi 28.6 77.2;Bengaluru 13.0 77.6;Hyderabad 17.4 78.5;Chennai 13.1 80.3;Kolkata 22.6 88.4;Pune 18.5 73.9;Ahmedabad 23.0 72.6;Jaipur 26.9 75.8;Kochi 10.0 76.3;Lucknow 26.8 80.9;Chandigarh 30.7 76.8
Pakistan|Karachi 24.9 67.0;Lahore 31.5 74.3;Islamabad 33.7 73.0
Bangladesh|Dhaka 23.8 90.4
Sri Lanka|Colombo 6.9 79.9
Nepal|Kathmandu 27.7 85.3
Singapore|Singapore 1.3 103.8
Malaysia|Kuala Lumpur 3.1 101.7;Penang 5.4 100.3;Johor Bahru 1.5 103.7;Kota Kinabalu 6.0 116.1
Indonesia|Jakarta -6.2 106.8;Surabaya -7.3 112.7;Bandung -6.9 107.6;Denpasar -8.7 115.2
Philippines|Manila 14.6 121.0;Cebu City 10.3 123.9;Davao 7.1 125.6
Thailand|Bangkok 13.8 100.5;Chiang Mai 18.8 99.0;Phuket 7.9 98.4
Vietnam|Ho Chi Minh City 10.8 106.7;Hanoi 21.0 105.8;Da Nang 16.1 108.2
China|Beijing 39.9 116.4;Shanghai 31.2 121.5;Guangzhou 23.1 113.3;Shenzhen 22.5 114.1;Chengdu 30.7 104.1;Hangzhou 30.3 120.2;Wuhan 30.6 114.3;Xi'an 34.3 108.9
Hong Kong|Hong Kong 22.3 114.2
Taiwan|Taipei 25.0 121.5;Kaohsiung 22.6 120.3
Japan|Tokyo 35.7 139.7;Osaka 34.7 135.5;Kyoto 35.0 135.8;Yokohama 35.4 139.6;Nagoya 35.2 136.9;Sapporo 43.1 141.4;Fukuoka 33.6 130.4;Hiroshima 34.4 132.5
South Korea|Seoul 37.6 127.0;Busan 35.2 129.1;Incheon 37.5 126.7
UAE|Dubai 25.2 55.3;Abu Dhabi 24.5 54.4
Saudi Arabia|Riyadh 24.7 46.7;Jeddah 21.5 39.2
Qatar|Doha 25.3 51.5
Israel|Tel Aviv 32.1 34.8;Jerusalem 31.8 35.2
Egypt|Cairo 30.0 31.2;Alexandria 31.2 29.9
South Africa|Johannesburg -26.2 28.0;Cape Town -33.9 18.4;Durban -29.9 31.0;Pretoria -25.7 28.2;Gqeberha -34.0 25.6
Nigeria|Lagos 6.5 3.4;Abuja 9.1 7.5
Kenya|Nairobi -1.3 36.8;Mombasa -4.0 39.7
Ghana|Accra 5.6 -0.2
Morocco|Casablanca 33.6 -7.6;Marrakesh 31.6 -8.0
Brazil|São Paulo -23.6 -46.6;Rio de Janeiro -22.9 -43.2;Brasília -15.8 -47.9;Salvador -13.0 -38.5;Belo Horizonte -19.9 -43.9;Porto Alegre -30.0 -51.2;Curitiba -25.4 -49.3;Recife -8.1 -34.9
Argentina|Buenos Aires -34.6 -58.4;Córdoba -31.4 -64.2;Mendoza -32.9 -68.8
Chile|Santiago -33.4 -70.7;Valparaíso -33.0 -71.6
Colombia|Bogotá 4.7 -74.1;Medellín 6.2 -75.6;Cali 3.4 -76.5
Peru|Lima -12.0 -77.0
Uruguay|Montevideo -34.9 -56.2
Mexico|Mexico City 19.4 -99.1;Guadalajara 20.7 -103.3;Monterrey 25.7 -100.3;Tijuana 32.5 -117.0;Cancún 21.2 -86.9
Fiji|Suva -18.1 178.4
Papua New Guinea|Port Moresby -9.4 147.2
`;

export const CITIES = LIST.trim().split('\n').flatMap((line) => {
  const [region, cities] = line.split('|');
  return cities.split(';').map((c) => {
    const [, name, lat, lon] = /^(.+) (-?[\d.]+) (-?[\d.]+)$/.exec(c);
    return { name, region, lat: Number(lat), lon: Number(lon) };
  });
});

const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').toLowerCase().trim();

/**
 * Matches for what someone typed. Any place on Earth works as "Name -31.9, 141.4".
 * tzPlaces (one city per time zone) fills in places the main list lacks.
 */
export function findPlaces(text, tzPlaces = {}, max = 6) {
  const typed = /^(.*?)[\s,]*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/.exec(text.trim());
  if (typed) {
    const lat = Number(typed[2]), lon = Number(typed[3]);
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return [];
    return [{ name: typed[1].trim().slice(0, 40) || 'My place', region: `${lat}, ${lon}`, lat: round1(lat), lon: round1(lon) }];
  }
  const q = plain(text);
  if (q.length < 2) return [];
  const extra = Object.entries(tzPlaces).map(([zone, [lat, lon, name]]) => ({ name, region: zone.split('/')[0].replace('_', ' '), lat, lon }))
    .filter((p) => !CITIES.some((c) => plain(c.name) === plain(p.name) && Math.abs(c.lat - p.lat) < 1));
  const rank = (p) => { const n = plain(p.name); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(` ${q}`) ? 2 : plain(`${p.name}, ${p.region}`).startsWith(q) ? 1 : 9; };
  const seen = new Set();
  return [...CITIES, ...extra].map((p) => [rank(p), p]).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).map(([, p]) => p)
    .filter((p) => { const k = `${p.name}|${p.lat}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
}

const round1 = (v) => Math.round(v * 10) / 10;
export const validPlace = (p) => !!p && typeof p.name === 'string' && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
