# Message and URL classifiers

```
python -m backend.app.ml.train      # retrain on the training data, saves models/ (add "message" or "url" for one)
python -m backend.app.ml.evaluate   # score on the held-out test data, writes metrics.json
```

Run both from the project root with `PYTHONPATH=.`. The results are in `metrics.json`.

- **Message model:** the required F1 >= 0.85 applies to this one (`message.overall`).
- **App verdict:** `app_verdict_*` scores what `/api/safety/scan` returns, which combines the model with the rules.
- **URL model:** a supporting signal next to the URL rules. Its fairest figure is `one_url_per_domain`.

## Adding real messages from your phones

Append them to `datasets/indian_messages_test.txt` with origin `real`, after replacing names and numbers, then
run `evaluate`. They are reported separately as `real_phone_messages`. Never train on that file.

## Where the Indian messages come from

None of them were collected from phones. The origin column says who wrote each one:

| Origin | Count | Written by | Used for |
| --- | --- | --- | --- |
| `synthetic` | 555 | Claude, for this project | 444 training, 111 test |
| `synthetic_b` | 60 (40 genuine, 20 scam) | another AI assistant | training only, never the test file |
| `real` | 0 so far | real phone messages, to be added | test only |

Of the 60 `synthetic_b` messages, training uses 53. `data.py` leaves out 7 that are nearly the same as a test
message, because learning them would raise the score without making the model better. Another 6 share a
scenario with the test file (such as bank debit alerts) in different words, and are used.

## Decision threshold

`train.py` picks the highest threshold that still catches 85% of the scams, on validation splits of the training
data only. It is currently 0.56. On Indian messages alone, recall in those splits was below 85%; keeping it at
85% there would have needed a threshold near 0.28 and many more false alarms.

## Limits

- All scores on Indian messages come from synthetic text, so they may not match real messages.
- The Indian test set has 111 messages, so a change of a few messages moves its scores by several points.
- Variants of a message, in any language, are kept on one side of the train/test split (apart from the shared
  `synthetic_b` scenarios above), and so are the URLs of one domain.

## Data

| File | Source |
| --- | --- |
| `sms_spam_collection.tsv` | [UCI SMS Spam Collection](https://archive.ics.uci.edu/dataset/228/sms+spam+collection), Almeida & Hidalgo, CC BY 4.0 |
| `public_urls.csv.gz` (`phiusiil`) | [PhiUSIIL](https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset), Prasad & Chandra, CC BY 4.0. Website names only, because every legitimate URL there lacks a path |
| `public_urls.csv.gz` (`webpage`) | [Web page phishing detection](https://data.mendeley.com/datasets/c2gw7fy2j4/3), Hannousse & Yahiouche, CC BY 4.0 |
| `indian_messages_*.txt` | Synthetic, see above |
| `indian_urls.txt` | Synthetic phishing addresses and genuine Indian sites, listed by Claude for this project |
