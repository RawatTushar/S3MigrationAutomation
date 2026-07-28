FROM node:20

# Install inotify for watcher.sh
RUN apt-get update && apt-get install -y inotify-tools

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

RUN chmod +x watcher.sh

CMD ["bash", "watcher.sh"]
