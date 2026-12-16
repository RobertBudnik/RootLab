# /etc/profile.d on the target and the SOC server: "sudo nmap ..." shows the hint at once
# instead of asking for a password the learner does not know. Other uses of sudo work as usual.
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
