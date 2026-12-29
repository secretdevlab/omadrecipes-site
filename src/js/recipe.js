(function () {
  const block = document.querySelector("[data-short-embed]");
  if (!block) return;
  const facade = block.querySelector(".video-facade");
  if (!facade) return;
  facade.addEventListener("click", () => {
    block.classList.add("is-playing");
  });
})();
