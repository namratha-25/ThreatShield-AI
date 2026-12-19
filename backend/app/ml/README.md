# Message and URL classifiers

```
python -m backend.app.ml.train      # retrain on the training data, saves models/
python -m backend.app.ml.evaluate   # score on the held-out test data, writes metrics.json
```

Run both from the project root with `PYTHONPATH=.`. The results are in `metrics.json`.

- **Message model:** the required F1 >= 0.85 applies to this one (`message.overall`).
- **URL model:** a supporting signal next to the URL rules. Its fairest figure is `one_url_per_domain`.

## Adding real messages from your phones

Append them to `datasets/indian_messages_test.txt` with origin `real`, after replacing names and numbers, then
run `evaluate`. They are reported separately as `real_phone_messages`. Never train on that file.

## Limits

- The Indian messages are synthetic and have one author, so scores on them may not match real messages.
- Variants of a message, in any language, are kept on one side of the train/test split, and so are the URLs of one domain.

## Data

| File | Source |
| --- | --- |
| `sms_spam_collection.tsv` | [UCI SMS Spam Collection](https://archive.ics.uci.edu/dataset/228/sms+spam+collection), Almeida & Hidalgo, CC BY 4.0 |
| `public_urls.csv.gz` (`phiusiil`) | [PhiUSIIL](https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset), Prasad & Chandra, CC BY 4.0. Website names only, because every legitimate URL there lacks a path |
| `public_urls.csv.gz` (`webpage`) | [Web page phishing detection](https://data.mendeley.com/datasets/c2gw7fy2j4/3), Hannousse & Yahiouche, CC BY 4.0 |
| `indian_messages_*.txt`, `indian_urls.txt` | Written for this project |
