#!/usr/bin/env bash
# Corre no servidor do projecto, de minuto a minuto. Pergunta à plataforma se há um pedido
# (publicar, voltar, registos, repor), corre o comando que ESTÁ ESCRITO NESTE SERVIDOR, e diz como correu.
# A plataforma não entra aqui, e nada do que se escreve lá é executado: só vem uma de quatro palavras e um commit.
#
#   uso: publicar.sh /caminho/publicar.conf        (o ficheiro só pode ser lido por quem corre isto: chmod 600)
set -uo pipefail
CONF="${1:?diga onde está o publicar.conf}"
[ -z "$(find "$CONF" -perm /077 2>/dev/null)" ] || { echo "O $CONF tem a chave: chmod 600 $CONF" >&2; exit 1; }
PUBLICAR='' VOLTAR='' REGISTOS='' REPOR=''
# shellcheck disable=SC1090
. "$CONF"
: "${ENDERECO:?}" "${CHAVE:?}" "${AMBIENTE:?}" "${PASTA:?}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
exec 9>"${TMPDIR:-/tmp}/publicar-$(printf '%s' "$CONF" | cksum | cut -d' ' -f1).lock"; flock -n 9 || exit 0
# A chave vai num ficheiro, e não na linha de comando, onde outros utilizadores a podiam ver.
(umask 077; printf 'Authorization: Bearer %s\n' "$CHAVE" > "$TMP/cabecalho")
LINHA="$(curl -fsS -m 20 -H "@$TMP/cabecalho" "$ENDERECO/ordens/seguinte?ambiente=$AMBIENTE")" || exit 1
[ -n "$LINHA" ] || exit 0
read -r ID ACCAO COMMIT <<< "$LINHA"
[[ "$ID" =~ ^ord_[A-Za-z0-9]+$ ]] || exit 1
[[ -z "${COMMIT:-}" || "$COMMIT" =~ ^[0-9a-f]{7,40}$ ]] || exit 1
case "$ACCAO" in
  publicar) COMANDO="$PUBLICAR" ;; voltar) COMANDO="$VOLTAR" ;; registos) COMANDO="$REGISTOS" ;; repor) COMANDO="$REPOR" ;; *) exit 1 ;;
esac
OK=0
if [ -z "$COMANDO" ]; then echo "Falta escrever o comando «$ACCAO» no publicar.conf deste servidor." > "$TMP/saida"
elif cd "$PASTA" 2> "$TMP/saida"; then (export COMMIT="${COMMIT:-}"; exec 9>&-; bash -c "$COMANDO") >> "$TMP/saida" 2>&1 < /dev/null && OK=1; fi
AGORA="$(git -C "$PASTA" rev-parse --short=12 HEAD 2>/dev/null || true)"
tail -c 60000 "$TMP/saida" > "$TMP/fim"
# Se foi a própria plataforma que se publicou, ela pode estar a arrancar: insiste durante uns minutos.
curl -fsS -m 30 --retry 20 --retry-delay 10 --retry-all-errors -H "@$TMP/cabecalho" -H 'Content-Type: text/plain' --data-binary "@$TMP/fim" "$ENDERECO/ordens/$ID?ok=$OK&commit=$AGORA" > /dev/null
