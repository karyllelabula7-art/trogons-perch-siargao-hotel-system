USE `trogons_perch_db`;

UPDATE `experience_offerings`
SET `image_path` = 'assets/images/view2.jpg'
WHERE `name` = 'Sunset Outrigging'
  AND `image_path` = 'assets/images/view1.jpg';

UPDATE `experience_offerings`
SET `image_path` = 'assets/images/image3.jpg'
WHERE `name` = 'Lagoon Exploration'
  AND `image_path` = 'assets/images/s1.jpg';
