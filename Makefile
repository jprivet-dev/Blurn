PORT ?= 3000

.PHONY: start stop

start:
	@npx --yes serve --no-request-logging --no-clipboard --no-port-switching --listen $(PORT) &

stop:
	@pkill -f "[s]erve .*--listen $(PORT)" && echo "Stopped" || echo "Not running"
