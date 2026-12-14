# /etc/profile.d na celu i serwerze SOC: "sudo nmap ..." od razu pokazuje wskazówkę,
# zamiast pytać o hasło, którego kursant nie zna. Inne użycia sudo działają bez zmian.
sudo() {
  for _pa_arg in "$@"; do
    case "$_pa_arg" in
      -*) continue ;;
      nmap | */nmap) unset _pa_arg; /usr/local/bin/nmap; return 127 ;;
      *) break ;;
    esac
  done
  unset _pa_arg
  command sudo "$@"
}
