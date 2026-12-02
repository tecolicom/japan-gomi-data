# ABR 町字マスター (同梱版)

デジタル庁 アドレス・ベース・レジストリ (ABR) の町字マスター (県版フルセット) 47 都道府県分。
`areas` の読み (yomi) と町字ID (machiaza_id) を付けるのに使う。

- 出典: 「アドレス・ベース・レジストリ 町字マスター」(デジタル庁)
  (https://data.address-br.digital.go.jp/mt_town_fullset/pref/mt_town_fullset_prefNN.csv.zip)
- 利用条件: [公共データ利用規約 (第1.0版) (PDL1.0)](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0)
  ([ABR の利用規約](https://www.digital.go.jp/policies/base_registry_address_tos))
- zip は配信元から取得したまま、加工していない。取得日は `manifest.json` の `fetched`

`tools/_lib/abr.mjs` は配信元を先に試し、届かないとき (海外からの接続で 403 になるなど) だけ
この同梱版を使う。どちらを使ったかは各 extractor の `cache/abr-source.txt` に残る
(`network` か `bundle:<取得日>`)。

取り直すときは `make update-abr`。
