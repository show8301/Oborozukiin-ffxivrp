(() => {
  const { document } = globalThis;
  const roster = [
    {
      role: "經理",
      members: [
        {
          name: "角色示意 A",
          photo: "./staff-a.webp",
          bio: "喜歡在紙門邊留一盞燈，等來客慢慢入座。",
          service: "迎賓接待 · 輕 RP",
        },
      ],
    },
    {
      role: "服務生",
      members: [
        {
          name: "角色示意 B",
          photo: "./staff-b.webp",
          bio: "喜歡茶香與閒談，常在和室為來客介紹當晚的茶點。",
          service: "茶席介紹 · 中 RP",
        },
      ],
    },
    {
      role: "指名人員",
      members: [
        {
          name: "角色示意 C",
          photo: "./staff-c.webp",
          bio: "最熟悉月下的庭院，也喜歡聽旅人說路上的故事。",
          service: "庭院導覽 · 輕 RP",
        },
      ],
    },
  ];

  const toggle = document.getElementById("scroll-toggle");
  const toggleLabel = document.getElementById("toggle-label");
  const staffList = document.getElementById("staff-list");
  const groups = document.getElementById("staff-groups");
  const staffName = document.getElementById("staff-name");
  const staffRole = document.getElementById("staff-role");
  const staffPhoto = document.getElementById("staff-photo");
  const staffBio = document.getElementById("staff-bio");
  const staffService = document.getElementById("staff-service");
  const status = document.getElementById("staff-status");
  let selectedPlaque;

  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    toggleLabel.textContent = open ? "收起名單" : "選擇店員";
    staffList.setAttribute("aria-hidden", String(!open));
    staffList.inert = !open;
  }

  function selectStaff(member, role, plaque) {
    selectedPlaque.setAttribute("aria-pressed", "false");
    plaque.setAttribute("aria-pressed", "true");
    selectedPlaque = plaque;
    staffName.textContent = member.name;
    staffRole.textContent = role;
    staffPhoto.src = member.photo;
    staffPhoto.alt = `${member.name}的形象照`;
    staffBio.textContent = member.bio;
    staffService.textContent = member.service;
    toggle.focus();
    setOpen(false);
    status.textContent = `已顯示${role}${member.name}的介紹`;
  }

  for (const { role, members } of roster) {
    const group = document.createElement("section");
    group.className = "staff-group";
    const heading = document.createElement("h2");
    heading.textContent = role;
    const list = document.createElement("ul");
    for (const member of members) {
      const item = document.createElement("li");
      const plaque = document.createElement("button");
      plaque.type = "button";
      plaque.className = "plaque";
      const initiallySelected = selectedPlaque === undefined;
      plaque.setAttribute("aria-pressed", String(initiallySelected));
      if (initiallySelected) selectedPlaque = plaque;
      const name = document.createElement("span");
      name.textContent = member.name;
      const indicator = document.createElement("span");
      indicator.className = "selected-label";
      indicator.setAttribute("aria-hidden", "true");
      indicator.textContent = "已選取";
      plaque.append(name, indicator);
      plaque.addEventListener("click", () => selectStaff(member, role, plaque));
      item.append(plaque);
      list.append(item);
    }
    group.append(heading, list);
    groups.append(group);
  }

  toggle.addEventListener("click", () => {
    setOpen(toggle.getAttribute("aria-expanded") === "false");
  });

  staffList.parentElement.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
      event.preventDefault();
      toggle.focus();
      setOpen(false);
    }
  });
})();
