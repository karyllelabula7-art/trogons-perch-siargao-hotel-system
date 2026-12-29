USE `trogons_perch_db`;

UPDATE `experience_offerings`
SET `description` = 'Take a private surf lesson shaped around your experience level and the day''s conditions. It''s a chance to learn at your own pace and spend more time on the water.'
WHERE `name` = 'Private Surf Lessons'
 AND `description` = 'Contact the resort to confirm current availability, schedule, inclusions, and final pricing.';

UPDATE `experience_offerings`
SET `description` = 'Take in Siargao''s coastline from an outrigger as the day winds down. A simple way to enjoy the ocean and the island''s evening scenery.'
WHERE `name` = 'Sunset Outrigging'
 AND `description` = 'Contact the resort to confirm current availability, schedule, inclusions, and final pricing.';

UPDATE `experience_offerings`
SET `description` = 'Slow down and explore Siargao''s lagoon scenery from a different perspective. Ask our team about the route and outing details available during your stay.'
WHERE `name` = 'Lagoon Exploration'
 AND `description` = 'Contact the resort to confirm current availability, schedule, inclusions, and final pricing.';

UPDATE `experience_offerings`
SET `description` = 'Discover Filipino flavors and island cooking traditions through a food-focused experience. Ask our team about the current menu and options for your visit.'
WHERE `name` = 'Filipino Culinary'
 AND `description` = 'Contact the resort to confirm current availability, schedule, inclusions, and final pricing.';
